function showStartupError() {
  const status = document.getElementById('app-startup-status')
  if (status) status.textContent = 'Não foi possível carregar a Rede Busca. Recarregue a página para tentar novamente.'
}

window.addEventListener('error', (event) => {
  if (event.target instanceof HTMLScriptElement) showStartupError()
}, true)

window.setTimeout(showStartupError, 15_000)

document.getElementById('app-startup-reload')?.addEventListener('click', (event) => {
  event.preventDefault()
  window.location.reload()
})
