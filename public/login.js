const form = document.querySelector('#login-form');
const error = document.querySelector('#login-error');
const submit = document.querySelector('#login-submit');
document.querySelector('#show-password').addEventListener('click', event => {
  const input = document.querySelector('#password');
  const visible = input.type === 'password';
  input.type = visible ? 'text' : 'password';
  event.currentTarget.textContent = visible ? 'Ocultar' : 'Mostrar';
  event.currentTarget.setAttribute('aria-label', visible ? 'Ocultar senha' : 'Mostrar senha');
  event.currentTarget.setAttribute('aria-pressed', String(visible));
});
form.addEventListener('submit', async event => {
  event.preventDefault();
  submit.disabled = true; submit.textContent = 'Entrando…'; error.textContent = '';
  try {
    const response = await fetch('/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || 'Não foi possível entrar.');
    location.replace('/');
  } catch (failure) {
    error.textContent = failure instanceof TypeError ? 'Sem conexão com o servidor. Tente novamente.' : failure.message;
    submit.disabled = false; submit.textContent = 'Entrar';
  }
});
fetch('/api/auth/session').then(response => { if (response.ok) location.replace('/'); }).catch(() => {});
