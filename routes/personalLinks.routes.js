const express = require('express');
const { v4: uuidv4 } = require('uuid');

/**
 * Modular Personal Links Router (User-level)
 * Enforces zero-knowledge per-user isolation and safe URL validation
 */
module.exports = function createPersonalLinksRoutes(deps) {
  const router = express.Router();
  const {
    readJsonFile,
    writeJsonFileAtomic,
    PERSONAL_LINKS_FILE,
    requireAuth,
    logSecurityEvent
  } = deps;

  // --- Fetch User Personal Links ---
  router.get('/', requireAuth, async (req, res) => {
    const { search, category } = req.query;
    const allLinks = await readJsonFile(PERSONAL_LINKS_FILE, []);

    // Strict user isolation
    const userLinks = allLinks.filter(l => l.userId === req.user.id);
    const categories = Array.from(new Set(userLinks.map(l => (l.category || '').trim()).filter(Boolean))).sort();

    let filtered = userLinks;

    if (category && category !== 'ALL') {
      const catLower = String(category).toLowerCase().trim();
      filtered = filtered.filter(l => (l.category || '').toLowerCase().trim() === catLower);
    }

    if (search && search.trim()) {
      const q = String(search).toLowerCase().trim();
      filtered = filtered.filter(l =>
        (l.title && l.title.toLowerCase().includes(q)) ||
        (l.url && l.url.toLowerCase().includes(q)) ||
        (l.description && l.description.toLowerCase().includes(q)) ||
        (l.category && l.category.toLowerCase().includes(q))
      );
    }

    filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    res.json({
      links: filtered,
      totalCount: userLinks.length,
      filteredCount: filtered.length,
      categories
    });
  });

  // --- Add Personal Link ---
  router.post('/', requireAuth, async (req, res) => {
    const { title, url, description, category } = req.body;

    if (!title || typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: 'Link title is required' });
    }

    if (!url || typeof url !== 'string' || !url.trim()) {
      return res.status(400).json({ error: 'Destination URL is required' });
    }

    let parsedUrl;
    try {
      parsedUrl = new URL(url.trim());
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
        return res.status(400).json({ error: 'URL must use http:// or https:// protocol' });
      }
    } catch (e) {
      return res.status(400).json({ error: 'Invalid destination URL format' });
    }

    const allLinks = await readJsonFile(PERSONAL_LINKS_FILE, []);

    const isDuplicate = allLinks.some(l =>
      l.userId === req.user.id &&
      l.url.trim().toLowerCase() === parsedUrl.href.toLowerCase()
    );
    if (isDuplicate) {
      return res.status(400).json({ error: 'A personal link with this destination URL already exists in your list' });
    }

    const cleanTitle = String(title).trim().substring(0, 100);
    const cleanDescription = description ? String(description).trim().substring(0, 300) : '';
    const cleanCategory = category ? String(category).trim().substring(0, 50) : 'General';

    const newLink = {
      id: `plink-${uuidv4().substring(0, 8)}`,
      userId: req.user.id,
      title: cleanTitle,
      url: parsedUrl.href,
      description: cleanDescription,
      category: cleanCategory || 'General',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    allLinks.push(newLink);
    await writeJsonFileAtomic(PERSONAL_LINKS_FILE, allLinks);

    await logSecurityEvent({
      eventType: 'PERSONAL_LINK_CREATED',
      severity: 'INFO',
      userId: req.user.id,
      resourceId: newLink.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { title: newLink.title, url: newLink.url, category: newLink.category }
    });

    res.status(201).json({ success: true, link: newLink });
  });

  // --- Update Personal Link ---
  router.put('/:id', requireAuth, async (req, res) => {
    const { id } = req.params;
    const { title, url, description, category } = req.body;

    const allLinks = await readJsonFile(PERSONAL_LINKS_FILE, []);
    const link = allLinks.find(l => l.id === id);

    if (!link || link.userId !== req.user.id) {
      return res.status(404).json({ error: 'Personal link not found' });
    }

    if (!title || typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: 'Link title is required' });
    }

    if (!url || typeof url !== 'string' || !url.trim()) {
      return res.status(400).json({ error: 'Destination URL is required' });
    }

    let parsedUrl;
    try {
      parsedUrl = new URL(url.trim());
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
        return res.status(400).json({ error: 'URL must use http:// or https:// protocol' });
      }
    } catch (e) {
      return res.status(400).json({ error: 'Invalid destination URL format' });
    }

    const isDuplicate = allLinks.some(l =>
      l.id !== id &&
      l.userId === req.user.id &&
      l.url.trim().toLowerCase() === parsedUrl.href.toLowerCase()
    );
    if (isDuplicate) {
      return res.status(400).json({ error: 'Another personal link with this URL already exists in your list' });
    }

    link.title = String(title).trim().substring(0, 100);
    link.url = parsedUrl.href;
    link.description = description !== undefined ? String(description).trim().substring(0, 300) : link.description;
    link.category = category !== undefined ? (String(category).trim().substring(0, 50) || 'General') : link.category;
    link.updatedAt = new Date().toISOString();

    await writeJsonFileAtomic(PERSONAL_LINKS_FILE, allLinks);

    await logSecurityEvent({
      eventType: 'PERSONAL_LINK_UPDATED',
      severity: 'INFO',
      userId: req.user.id,
      resourceId: link.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { title: link.title, url: link.url, category: link.category }
    });

    res.json({ success: true, link });
  });

  // --- Delete Personal Link ---
  router.delete('/:id', requireAuth, async (req, res) => {
    const { id } = req.params;
    const allLinks = await readJsonFile(PERSONAL_LINKS_FILE, []);

    const index = allLinks.findIndex(l => l.id === id && l.userId === req.user.id);
    if (index === -1) {
      return res.status(404).json({ error: 'Personal link not found' });
    }

    const [deletedLink] = allLinks.splice(index, 1);
    await writeJsonFileAtomic(PERSONAL_LINKS_FILE, allLinks);

    await logSecurityEvent({
      eventType: 'PERSONAL_LINK_DELETED',
      severity: 'INFO',
      userId: req.user.id,
      resourceId: id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      result: 'SUCCESS',
      details: { title: deletedLink ? deletedLink.title : '' }
    });

    res.json({ success: true, message: 'Personal link deleted successfully' });
  });

  return router;
};
