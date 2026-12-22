import { translateBatch } from './i18n';

const originalTextMap = new WeakMap();
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'CODE', 'PRE', 'TEXTAREA', 'INPUT', 'SELECT', 'SVG', 'NOSCRIPT']);

function isTranslatableText(text) {
  const s = text.trim();
  if (!s || s.length < 2) return false;
  if (/^https?:\/\//i.test(s)) return false;
  if (/^[\d\s.,:%/+\-–—()]+$/.test(s)) return false;
  if (/^[A-Z0-9_-]{2,}$/.test(s) && !s.includes(' ')) return false;
  // Must contain at least one Latin letter to translate to Marathi
  return /[A-Za-z]/.test(s);
}

function collectTextNodes(root) {
  const nodes = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      if (SKIP_TAGS.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
      if (parent.closest('[data-no-translate="true"]')) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  let current;
  while ((current = walker.nextNode())) {
    nodes.push(current);
  }
  return nodes;
}

export async function applyDomTranslation(root, lang) {
  if (!root) return;
  const nodes = collectTextNodes(root);

  if (lang === 'en') {
    nodes.forEach((node) => {
      if (originalTextMap.has(node)) {
        node.nodeValue = originalTextMap.get(node);
      }
    });
    return;
  }

  const toTranslate = [];
  const targetNodes = [];

  nodes.forEach((node) => {
    if (!originalTextMap.has(node)) {
      originalTextMap.set(node, node.nodeValue);
    }
    const orig = originalTextMap.get(node);
    if (isTranslatableText(orig)) {
      toTranslate.push(orig.trim());
      targetNodes.push(node);
    }
  });

  if (toTranslate.length === 0) return;

  // Batch in chunks of 40 so Gemini JSON responses stay fast and reliable
  const translations = {};
  for (let i = 0; i < toTranslate.length; i += 40) {
    const chunk = toTranslate.slice(i, i + 40);
    const res = await translateBatch(chunk, lang);
    Object.assign(translations, res);
  }

  targetNodes.forEach((node) => {
    const orig = originalTextMap.get(node);
    if (!orig) return;
    const trimmed = orig.trim();
    const translated = translations[trimmed];
    if (translated && translated !== trimmed) {
      const leading = orig.match(/^\s*/)?.[0] || '';
      const trailing = orig.match(/\s*$/)?.[0] || '';
      node.nodeValue = `${leading}${translated}${trailing}`;
    }
  });
}
