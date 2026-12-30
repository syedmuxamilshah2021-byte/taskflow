/* Shared helpers used on every page */
(function () {
  const store = {
    get(key, fallback) {
      try {
        const v = localStorage.getItem('taskflow:' + key);
        return v === null ? fallback : JSON.parse(v);
      } catch (e) {
        return fallback;
      }
    },
    set(key, value) {
      try { localStorage.setItem('taskflow:' + key, JSON.stringify(value)); } catch (e) { /* storage blocked */ }
    },
    remove(key) {
      try { localStorage.removeItem('taskflow:' + key); } catch (e) { /* storage blocked */ }
    },
  };

  async function request(method, url, body, extraHeaders) {
    const headers = Object.assign({ 'Content-Type': 'application/json' }, extraHeaders || {});
    const token = store.get('token', null);
    if (token) headers.Authorization = 'Bearer ' + token;
    let res;
    try {
      res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
    } catch (e) {
      throw new Error('Network error, please check your connection');
    }
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (res.status === 401 && token && !/^\/api\/auth\/(login|register|logout)/.test(url)) {
      // Session expired (e.g. server restarted): sign out and ask to log in again
      store.remove('token'); store.remove('user');
      location.replace('./login?next=' + encodeURIComponent(location.pathname + location.search));
    }
    if (!res.ok) {
      const err = new Error((data && data.error) || 'Request failed (' + res.status + ')');
      err.status = res.status;
      throw err;
    }
    return data;
  }

  const api = {
    get: (u, h) => request('GET', u, null, h),
    post: (u, b, h) => request('POST', u, b || {}, h),
    patch: (u, b, h) => request('PATCH', u, b || {}, h),
    del: (u, h) => request('DELETE', u, null, h),
  };

  let toastTimer;
  function toast(message, type) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.className = 'show' + (type === 'error' ? ' error' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = ''; }, 3200);
  }

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function money(n) {
    return 'Rs ' + Number(n || 0).toLocaleString('en-PK');
  }

  function param(name) {
    return new URLSearchParams(location.search).get(name);
  }

  function formToObject(form) {
    const obj = {};
    new FormData(form).forEach((v, k) => { obj[k] = typeof v === 'string' ? v.trim() : v; });
    return obj;
  }

  function fmtDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d)) return iso;
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  // Wraps a form submit: disables the button, shows errors as toast.
  function handleForm(form, onSubmit) {
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = form.querySelector('[type="submit"]');
      const label = btn ? btn.textContent : '';
      if (btn) { btn.disabled = true; btn.textContent = 'Please wait...'; }
      try {
        await onSubmit(formToObject(form), form);
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = label; }
      }
    });
  }

  // Admin pages: key login, refresh and logout buttons. load(headers) fills the dashboard.
  function adminPanel(storeKey, load) {
    const login = document.getElementById('adminLogin');
    const area = document.getElementById('adminArea');
    const headers = () => ({ 'x-admin-key': store.get(storeKey, '') });
    async function refresh() {
      await load(headers());
      login.classList.add('hidden');
      area.classList.remove('hidden');
    }
    handleForm(login, async (data) => {
      store.set(storeKey, data.key);
      try { await refresh(); } catch (e) { store.remove(storeKey); throw e; }
    });
    const refreshBtn = document.getElementById('refreshBtn');
    if (refreshBtn) refreshBtn.addEventListener('click', () => refresh().catch((e) => toast(e.message, 'error')));
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) logoutBtn.addEventListener('click', () => {
      store.remove(storeKey);
      area.classList.add('hidden');
      login.classList.remove('hidden');
    });
    if (store.get(storeKey, '')) refresh().catch(() => store.remove(storeKey));
    return { headers, refresh };
  }

  function isoDate(d) {
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  function statCards(list) {
    return list.map(([label, value]) =>
      `<div class="card stat-card"><strong>${esc(value)}</strong><span class="muted">${esc(label)}</span></div>`).join('');
  }

  // Auth helpers (used by projects with user accounts)
  const auth = {
    token: () => store.get('token', null),
    user: () => store.get('user', null),
    loggedIn: () => Boolean(store.get('token', null)),
    save(data) { store.set('token', data.token); store.set('user', data.user); },
    clear() { store.remove('token'); store.remove('user'); },
    // Sends the visitor to /login and back here afterwards
    require() {
      if (auth.loggedIn()) return true;
      location.replace('./login?next=' + encodeURIComponent(location.pathname + location.search));
      return false;
    },
    async logout() {
      try { await api.post('/api/auth/logout'); } catch (e) { /* session may already be gone */ }
      auth.clear();
      location.href = './';
    },
  };

  function safeNext(fallback) {
    const next = param('next');
    // Only allow paths on this site ("//host" and "/\\host" would leave it)
    return next && /^\/(?![\/\\])/.test(next) ? next : fallback;
  }

  function initAuthForms() {
    const login = document.getElementById('loginForm');
    const register = document.getElementById('registerForm');
    if ((login || register) && auth.loggedIn()) { location.replace(safeNext('dashboard')); return; }
    handleForm(login, async (data) => {
      auth.save(await api.post('/api/auth/login', data));
      location.href = safeNext('dashboard');
    });
    handleForm(register, async (data) => {
      if (data.password !== data.confirm) throw new Error('Passwords do not match');
      auth.save(await api.post('/api/auth/register', data));
      location.href = safeNext('dashboard');
    });
    // Keep ?next= when switching between login and register
    document.querySelectorAll('[data-keep-next]').forEach((a) => {
      if (param('next')) a.href += '?next=' + encodeURIComponent(param('next'));
    });
    // Navbar: Login link becomes Logout when signed in
    const loginLink = document.querySelector('.nav-links a[href="login"]');
    if (loginLink && auth.loggedIn()) {
      loginLink.textContent = 'Logout';
      loginLink.href = '#logout';
      loginLink.addEventListener('click', (e) => { e.preventDefault(); auth.logout(); });
    }
  }

  // Stock photo URL from an Unsplash photo id (falls back to a neutral image)
  function img(id, w) {
    if (!id) return 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 3"><rect width="4" height="3" fill="#e5e7eb"/></svg>');
    return 'https://images.unsplash.com/photo-' + id + '?auto=format&fit=crop&w=' + (w || 800) + '&q=75';
  }

  function icon(name) {
    const d = (window.ICONS || {})[name];
    return d ? '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>' : '';
  }

  function stars(n) {
    return '<span class="stars js" aria-label="' + n + ' out of 5 stars">' +
      Array.from({ length: 5 }, (_, i) => '<svg class="ic' + (i < n ? ' fill' : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (window.ICONS || {}).star + '</svg>').join('') + '</span>';
  }

  // Navbar: mobile toggle + active link
  document.addEventListener('DOMContentLoaded', () => {
    const toggle = document.querySelector('.nav-toggle');
    const links = document.querySelector('.nav-links');
    if (toggle && links) toggle.addEventListener('click', () => links.classList.toggle('open'));
    const here = location.pathname.split('/').pop().replace(/\.html$/, '') || 'index';
    document.querySelectorAll('.nav-links a').forEach((a) => {
      const target = a.getAttribute('href').replace(/^\.\//, '').replace(/\.html$/, '') || 'index';
      if (target === here || (here === '/index' && target === '/')) a.classList.add('active');
    });
    document.querySelectorAll('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });

    initAuthForms();

    // Header shadow on scroll
    const siteNav = document.getElementById('siteNav');
    const onScroll = () => siteNav && siteNav.classList.toggle('scrolled', window.scrollY > 10);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    // Scroll reveal for elements marked .reveal
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      }), { threshold: 0.12 });
      document.querySelectorAll('.reveal').forEach((el) => io.observe(el));
      setTimeout(() => document.querySelectorAll('.reveal:not(.in)').forEach((el) => {
        if (el.getBoundingClientRect().top < window.innerHeight) el.classList.add('in');
      }), 1200);
    } else {
      document.querySelectorAll('.reveal').forEach((el) => el.classList.add('in'));
    }

    // Footer newsletter
    handleForm(document.getElementById('newsletterForm'), async (data, form) => {
      await api.post('/api/newsletter', data);
      form.reset();
      toast('Subscribed! Watch your inbox for offers.');
    });

    // Shared contact form (present on contact pages)
    handleForm(document.getElementById('contactForm'), async (data, form) => {
      await api.post('/api/contact', data);
      form.reset();
      toast('Demo form: message saved in this browser only. Use WhatsApp to reach us.');
    });
  });

  window.App = { api, store, toast, esc, money, param, fmtDate, handleForm, formToObject, adminPanel, isoDate, statCards, auth, img, icon, stars };
})();
