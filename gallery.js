const screenshotDialog = document.querySelector('#screenshot-dialog');

if (typeof screenshotDialog.showModal === 'function') {
  const screenshot = screenshotDialog.querySelector('img');
  const caption = screenshotDialog.querySelector('#screenshot-caption');
  let opener;

  document.querySelectorAll('.project-gallery a').forEach((link) => {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', (event) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;

      event.preventDefault();
      opener = link;
      const thumbnail = link.querySelector('img');
      screenshot.width = Number(thumbnail.getAttribute('width'));
      screenshot.height = Number(thumbnail.getAttribute('height'));
      screenshot.src = link.href;
      screenshot.alt = thumbnail.alt;
      caption.textContent = link.closest('figure').querySelector('figcaption').textContent;
      screenshotDialog.showModal();
    });
  });

  screenshotDialog.addEventListener('click', (event) => {
    if (event.target === screenshotDialog) screenshotDialog.close();
  });

  screenshotDialog.addEventListener('close', () => opener?.focus({ preventScroll: true }));
}
