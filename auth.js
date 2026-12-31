import { sb, S, handlers, view, toast, loadAccount } from './core.js?v=20261221h';
import { esc, friendlyError } from './lib.js?v=20261221h';

const val = (id) => (document.getElementById(id) || {}).value || '';
const redirectUrl = () => location.origin + location.pathname;

export function showLogin(message = '') {
  document.getElementById('nav').hidden = true;
  view().innerHTML = `<div class="pad">
    <h1 class="h1" style="margin-top:20px">Connexion</h1>
    <div class="mono" style="margin-top:10px">Espace OFFSTEP sécurisé</div>
    ${message ? `<div class="glass" role="status" style="padding:14px 16px;margin-top:16px;font-size:14px;line-height:1.45">${esc(message)}</div>` : ''}
    <button class="btn" style="margin-top:22px" data-act="google">Continuer avec Google</button>
    <div class="mono" style="text-align:center;margin:18px 0">ou avec votre e-mail</div>
    <label class="mono" for="em">E-mail</label><input class="inp" id="em" type="email" autocomplete="email" required>
    <label class="mono" for="pw">Mot de passe</label><input class="inp" id="pw" type="password" autocomplete="current-password" required>
    <button class="btn2" style="margin-top:18px" data-act="emailLogin">Me connecter</button>
    <button style="margin-top:8px;border:0;background:transparent;font-size:14px;font-weight:600;min-height:44px;width:100%" data-act="forgotPassword">Mot de passe oublié ?</button>
    <p style="margin-top:16px;text-align:center;font-size:13px;line-height:1.5">Pas encore de compte revendeur ? <a href="./inscription.html" style="font-weight:700;text-decoration:underline">Demander un accès</a></p>
  </div>`;
}

function showPasswordRecovery(message = '') {
  document.getElementById('nav').hidden = true;
  view().innerHTML = `<div class="pad">
    <h1 class="h1" style="margin-top:20px">Nouveau mot de passe</h1>
    ${message ? `<div class="glass" role="status" style="padding:14px;margin-top:16px">${esc(message)}</div>` : ''}
    <label class="mono" for="newPw" style="display:block;margin-top:22px">Nouveau mot de passe</label>
    <input class="inp" id="newPw" type="password" autocomplete="new-password">
    <label class="mono" for="confirmPw" style="display:block;margin-top:14px">Confirmer le mot de passe</label>
    <input class="inp" id="confirmPw" type="password" autocomplete="new-password">
    <button class="btn2" style="margin-top:18px" data-act="updatePassword">Enregistrer le nouveau mot de passe</button>
  </div>`;
}

sb.auth.onAuthStateChange((event) => {
  if (event === 'PASSWORD_RECOVERY') showPasswordRecovery();
  if (event === 'SIGNED_OUT') { S.session = null; S.profile = null; }
});

handlers.google = async () => {
  if (!/admin\.html$/i.test(location.pathname)) {
    localStorage.setItem('offstep.afterAuth', location.hash || '#/catalogue');
  }
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: redirectUrl() },
  });
  if (error) throw error;
};

handlers.emailLogin = async () => {
  const email = val('em').trim();
  const password = val('pw');
  if (!email || !password) throw new Error('Renseignez votre e-mail et votre mot de passe.');
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw error;
  location.reload();
};

handlers.forgotPassword = async () => {
  const email = val('em').trim();
  if (!email) throw new Error('Saisissez votre adresse e-mail avant de demander la réinitialisation.');
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: redirectUrl() });
  if (error) throw error;
  showLogin('Si cette adresse correspond à un compte OFFSTEP, un lien de réinitialisation vient d’être envoyé.');
};

handlers.updatePassword = async () => {
  const password = val('newPw');
  const confirmation = val('confirmPw');
  if (password.length < 10) throw new Error('Choisissez un mot de passe de 10 caractères minimum.');
  if (password !== confirmation) throw new Error('Les deux mots de passe ne correspondent pas.');
  const { error } = await sb.auth.updateUser({ password });
  if (error) throw error;
  await sb.auth.signOut();
  showLogin('Votre mot de passe a été modifié. Vous pouvez maintenant vous connecter.');
};

handlers.logout = async () => {
  const { error } = await sb.auth.signOut();
  if (error) throw error;
  localStorage.removeItem('offstep.afterAuth');
  location.hash = '';
  location.reload();
};

// Retourne true si l'utilisateur possède un compte OFFSTEP actif et autorisé.
export async function startSession() {
  const { data, error: sessionError } = await sb.auth.getSession();
  if (sessionError) { showLogin(friendlyError(sessionError.message)); return false; }
  if (!data.session) { showLogin(); return false; }
  S.session = data.session;
  const md = data.session.user.user_metadata || {};
  const claim = await sb.rpc('claim_profile', { p_name: md.name || md.full_name || null, p_phone: md.phone || null });
  if (claim.error) {
    await sb.auth.signOut();
    showLogin(friendlyError(claim.error.message));
    return false;
  }
  const { data: prof, error: profileError } = await sb.from('profiles').select('*').eq('auth_user_id', data.session.user.id).maybeSingle();
  if (profileError) {
    showLogin(friendlyError(profileError.message));
    return false;
  }
  if (!prof || !prof.active) {
    notice('Compte indisponible', 'Ce compte est désactivé. Contactez OFFSTEP.');
    return false;
  }
  S.profile = prof;
  if (prof.role !== 'revendeur') {
    notice('Compte administration', 'Ce compte n’est pas un compte revendeur. Utilisez l’application <b>Administration</b> ou <b>OFFSTEP NOTES</b>.',
      '<a class="btn" style="margin-top:16px;display:flex;align-items:center;justify-content:center" href="./admin.html">Administration</a><a class="btn2" style="margin-top:10px;display:flex;align-items:center;justify-content:center" href="./notes.html">OFFSTEP NOTES</a>');
    return false;
  }
  await loadAccount();
  return true;
}

function notice(title, text, extra = '') {
  document.getElementById('nav').hidden = true;
  const logout = S.session ? '<button class="btn2" style="margin-top:16px" data-act="logout">Se déconnecter</button>' : '';
  view().innerHTML = `<div class="pad"><h1 class="h1" style="margin-top:20px">${esc(title)}</h1><div class="glass" style="padding:18px;margin-top:18px;line-height:1.5">${text}</div>${extra}${logout}</div>`;
}
