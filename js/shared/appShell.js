document.addEventListener('click', event => {
  if (!(event.target instanceof Element)) return;

  if (event.target.closest('#closeButton')) {
    const message = document.getElementById('message');
    if (message) message.style.display = 'none';
    return;
  }

  const toggle = event.target.closest('#legend-toggle');
  const control = toggle?.closest('#legend-control');
  if (!toggle || !control) return;

  const expanded = control.classList.toggle('expanded');
  toggle.setAttribute('aria-expanded', String(expanded));
  if (!expanded) toggle.blur();
});
