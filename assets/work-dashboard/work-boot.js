const root = document.getElementById('work');
try {
  const { mountWorkView } = await import('./work-view.js');
  const snapshot = JSON.parse(document.getElementById('work-snapshot').textContent);
  mountWorkView(root, snapshot, { projectId: snapshot.projectId });
} catch {
  if (root) root.textContent = 'The project snapshot could not be loaded.';
}
