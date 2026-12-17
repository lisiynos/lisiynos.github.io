// site.js has already added the copy buttons. Only self-contained examples run in the Playground.
for (const code of document.querySelectorAll('pre > code.language-rust:not([data-file])')) {
  const link = document.createElement('a');
  const url = new URL('https://play.rust-lang.org/');
  url.searchParams.set('version', 'stable');
  url.searchParams.set('edition', '2024');
  url.searchParams.set('code', code.textContent);
  link.href = url.href;
  link.className = 'playground';
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = 'Rust Playground ↗';
  code.closest('.code-block').append(link);
}
