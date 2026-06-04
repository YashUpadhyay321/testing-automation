const KEY = "wtp_saved_templates_v1";

export function getSavedTemplates() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSavedTemplates(templates) {
  localStorage.setItem(KEY, JSON.stringify(Array.isArray(templates) ? templates : []));
  return getSavedTemplates();
}

export function addSavedTemplate(template) {
  const templates = getSavedTemplates();
  const next = [{ ...template, id: template.id || crypto.randomUUID() }, ...templates].slice(0, 25);
  return saveSavedTemplates(next);
}

export function removeSavedTemplate(id) {
  const next = getSavedTemplates().filter((template) => template.id !== id);
  return saveSavedTemplates(next);
}
