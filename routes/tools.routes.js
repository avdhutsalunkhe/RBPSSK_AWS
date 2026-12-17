/**
 * Enterprise Tools API Routes
 * Manages multiple operational tools & utility gateway links
 * Uses MongoDB for persistent storage
 */

const express = require('express');
const { v4: uuidv4 } = require('uuid');
const mongoDb = require('../lib/mongo_db');

const DEFAULT_TOOLS = [
  {
    id: 'tool-gateway-default',
    title: 'Enterprise Tools Gateway',
    url: 'http://192.168.1.91:8051/',
    category: 'Operations',
    description: 'Internal factory automation and operational tool suite on local LAN (192.168.1.91:8051).',
    createdAt: '2026-11-17T04:00:00.000Z',
    updatedAt: '2026-11-17T04:00:00.000Z',
    createdBy: 'system'
  }
];

function isSafeUrl(targetUrl) {
  if (!targetUrl || typeof targetUrl !== 'string') return false;
  const trimmed = targetUrl.trim();
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

module.exports = function createToolsRoutes(deps) {
  const router = express.Router();
  const { requireAuth, logSecurityEvent } = deps;

  const requireToolsAccess = (req, res, next) => {
    if (!req.session || !req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const hasAccess = req.user.role === 'superadmin' ||
                      req.user.username === '2668' ||
                      req.user.canAccessTools === true;
    if (!hasAccess) {
      if (typeof logSecurityEvent === 'function') {
        logSecurityEvent({
          eventType: 'AUTHORIZATION_FAILURE', severity: 'WARN',
          userId: req.user.id, ip: req.ip, userAgent: req.get('user-agent'),
          result: 'FAILURE', details: { attemptedResource: 'tools', path: req.originalUrl }
        }).catch(() => {});
      }
      return res.status(403).json({ error: 'Access denied: You do not have permission to access Enterprise Tools.' });
    }
    next();
  };

  const requireAdminAccess = (req, res, next) => {
    const isAdmin = req.user.role === 'superadmin' || req.user.role === 'admin' || req.user.username === '2668';
    if (!isAdmin) return res.status(403).json({ error: 'Administrative privileges required to manage tools' });
    next();
  };

  router.use(requireAuth, requireToolsAccess);

  // 1. Fetch All Tools
  router.get('/', async (req, res) => {
    try {
      let tools = await mongoDb.getTools();
      if (!Array.isArray(tools) || tools.length === 0) {
        await mongoDb.saveAllTools(DEFAULT_TOOLS);
        tools = DEFAULT_TOOLS;
      }

      const { search, category } = req.query;
      let filtered = [...tools];

      if (category && category !== 'ALL') {
        const catLower = String(category).toLowerCase().trim();
        filtered = filtered.filter(t => (t.category || '').toLowerCase().trim() === catLower);
      }
      if (search && search.trim()) {
        const q = String(search).toLowerCase().trim();
        filtered = filtered.filter(t =>
          (t.title && t.title.toLowerCase().includes(q)) ||
          (t.url && t.url.toLowerCase().includes(q)) ||
          (t.description && t.description.toLowerCase().includes(q)) ||
          (t.category && t.category.toLowerCase().includes(q))
        );
      }

      const categories = Array.from(new Set(tools.map(t => (t.category || 'General').trim()).filter(Boolean))).sort();
      res.json({
        tools: filtered,
        categories: ['ALL', ...categories],
        canManage: req.user.role === 'superadmin' || req.user.role === 'admin' || req.user.username === '2668'
      });
    } catch (err) {
      res.status(500).json({ error: 'Failed to retrieve tools' });
    }
  });

  // 2. Add New Tool
  router.post('/', requireAdminAccess, async (req, res) => {
    try {
      const { title, url, category, description } = req.body;
      if (!title || typeof title !== 'string' || !title.trim())
        return res.status(400).json({ error: 'Tool title is required' });
      if (!url || !isSafeUrl(url))
        return res.status(400).json({ error: 'Valid HTTP/HTTPS tool URL is required' });

      const now = new Date().toISOString();
      const newTool = {
        id: `tool-${uuidv4()}`,
        title: String(title).trim().substring(0, 100),
        url: String(url).trim(),
        category: category && typeof category === 'string' ? category.trim().substring(0, 50) : 'Operations',
        description: description && typeof description === 'string' ? description.trim().substring(0, 300) : '',
        createdAt: now, updatedAt: now,
        createdBy: req.user.username || req.user.id
      };

      await mongoDb.saveTool(newTool);
      if (typeof logSecurityEvent === 'function') {
        await logSecurityEvent({ eventType: 'TOOL_CREATED', severity: 'INFO', userId: req.user.id, ip: req.ip,
          userAgent: req.get('user-agent'), result: 'SUCCESS',
          details: { toolId: newTool.id, title: newTool.title, url: newTool.url } }).catch(() => {});
      }
      res.status(201).json({ success: true, tool: newTool });
    } catch (err) {
      res.status(500).json({ error: err.message || 'Failed to create tool' });
    }
  });

  // 3. Update Tool
  router.put('/:id', requireAdminAccess, async (req, res) => {
    try {
      const toolId = req.params.id;
      const { title, url, category, description } = req.body;
      const tool = await mongoDb.getToolById(toolId);
      if (!tool) return res.status(404).json({ error: 'Tool not found' });

      if (title !== undefined) {
        if (!title || typeof title !== 'string' || !title.trim())
          return res.status(400).json({ error: 'Tool title cannot be empty' });
        tool.title = String(title).trim().substring(0, 100);
      }
      if (url !== undefined) {
        if (!url || !isSafeUrl(url))
          return res.status(400).json({ error: 'Valid HTTP/HTTPS tool URL is required' });
        tool.url = String(url).trim();
      }
      if (category !== undefined)
        tool.category = category && typeof category === 'string' ? category.trim().substring(0, 50) : 'Operations';
      if (description !== undefined)
        tool.description = description && typeof description === 'string' ? description.trim().substring(0, 300) : '';
      tool.updatedAt = new Date().toISOString();

      await mongoDb.saveTool(tool);
      if (typeof logSecurityEvent === 'function') {
        await logSecurityEvent({ eventType: 'TOOL_UPDATED', severity: 'INFO', userId: req.user.id, ip: req.ip,
          userAgent: req.get('user-agent'), result: 'SUCCESS', details: { toolId, title: tool.title } }).catch(() => {});
      }
      res.json({ success: true, tool });
    } catch (err) {
      res.status(500).json({ error: err.message || 'Failed to update tool' });
    }
  });

  // 4. Delete Tool
  router.delete('/:id', requireAdminAccess, async (req, res) => {
    try {
      const toolId = req.params.id;
      const existing = await mongoDb.getToolById(toolId);
      if (!existing) return res.status(404).json({ error: 'Tool not found' });

      await mongoDb.deleteTool(toolId);
      if (typeof logSecurityEvent === 'function') {
        await logSecurityEvent({ eventType: 'TOOL_DELETED', severity: 'WARN', userId: req.user.id, ip: req.ip,
          userAgent: req.get('user-agent'), result: 'SUCCESS', details: { toolId, title: existing.title } }).catch(() => {});
      }
      res.json({ success: true, message: 'Tool deleted successfully' });
    } catch (err) {
      res.status(500).json({ error: err.message || 'Failed to delete tool' });
    }
  });

  return router;
};
