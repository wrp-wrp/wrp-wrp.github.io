// Site visitors never see author controls. Only the tab started in Studio opts in.
window.addEventListener('pageshow', () => {
  document.querySelector('.editing-tools')?.remove();
  if (document.body.classList.contains('studio-page')) return;
  try {
    if (sessionStorage.getItem('rprp.pick') !== '1') return;
  } catch {
    return;
  }
  const tools = document.createElement('nav');
  tools.className = 'editing-tools';
  tools.setAttribute('aria-label', 'Editing');
  const slug = document.querySelector('article[data-post-slug]')?.dataset.postSlug;
  const studio = document.createElement('a');
  studio.href = '/studio/';
  studio.textContent = 'Back to Studio';
  if (slug) {
    const edit = document.createElement('a');
    edit.href = '/studio/?edit=' + encodeURIComponent(slug);
    edit.textContent = 'Edit post';
    tools.append(edit);
  } else {
    const hint = document.createElement('span');
    hint.textContent = 'Pick a post to edit';
    tools.append(hint);
  }
  const exit = document.createElement('button');
  exit.type = 'button';
  exit.textContent = 'Exit';
  exit.onclick = () => {
    sessionStorage.removeItem('rprp.pick');
    sessionStorage.removeItem('rprp.return');
    tools.remove();
  };
  tools.append(studio, exit);
  document.querySelector('.site-header').append(tools);
});
