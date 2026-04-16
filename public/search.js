(function() {
  var overlay = document.createElement('div');
  overlay.id = 'searchOverlay';
  overlay.style.cssText = 'display:none;position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,.5);z-index:9999;opacity:0;transition:opacity .25s';

  var modal = document.createElement('div');
  modal.style.cssText = 'position:absolute;top:0;left:0;right:0;background:var(--white,#fff);box-shadow:0 8px 32px rgba(0,0,0,.15);transform:translateY(-100%);transition:transform .3s ease';

  var inner = document.createElement('div');
  inner.style.cssText = 'max-width:720px;margin:0 auto;padding:20px 24px';

  var row = document.createElement('div');
  row.style.cssText = 'display:flex;align-items:center;gap:12px';

  var icon = document.createElement('span');
  icon.innerHTML = '&#128269;';
  icon.style.cssText = 'font-size:20px;flex-shrink:0';

  var input = document.createElement('input');
  input.type = 'text';
  input.id = 'searchInput';
  input.placeholder = 'Search products...';
  input.autocomplete = 'off';
  input.style.cssText = 'flex:1;border:none;outline:none;font-size:18px;font-family:Karla,sans-serif;color:var(--text,#333);background:transparent;padding:8px 0';

  var closeBtn = document.createElement('button');
  closeBtn.innerHTML = '&times;';
  closeBtn.style.cssText = 'border:none;background:none;font-size:28px;cursor:pointer;color:var(--muted,#888);padding:0 4px;line-height:1';

  row.appendChild(icon);
  row.appendChild(input);
  row.appendChild(closeBtn);
  inner.appendChild(row);

  var results = document.createElement('div');
  results.id = 'searchResults';
  results.style.cssText = 'margin-top:12px;max-height:60vh;overflow-y:auto';
  inner.appendChild(results);

  modal.appendChild(inner);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  var products = null;
  var isOpen = false;

  function openSearch(e) {
    if (e) e.preventDefault();
    overlay.style.display = 'block';
    requestAnimationFrame(function() {
      overlay.style.opacity = '1';
      modal.style.transform = 'translateY(0)';
    });
    isOpen = true;
    input.value = '';
    results.innerHTML = '';
    setTimeout(function() { input.focus(); }, 100);
    if (!products) loadProducts();
  }

  function closeSearch() {
    overlay.style.opacity = '0';
    modal.style.transform = 'translateY(-100%)';
    setTimeout(function() { overlay.style.display = 'none'; }, 300);
    isOpen = false;
  }

  function loadProducts() {
    fetch('/api/products')
      .then(function(r) { return r.json(); })
      .then(function(data) { products = data; })
      .catch(function() {});
  }

  function doSearch() {
    var q = input.value.trim().toLowerCase();
    if (!q || !products) {
      results.innerHTML = q && !products ? '<div style="padding:16px;color:var(--muted,#888);font-family:Karla,sans-serif;font-size:14px">Loading products...</div>' : '';
      return;
    }

    var terms = q.split(/\s+/);
    var scored = products.map(function(p) {
      var name = (p.name || '').toLowerCase();
      var cat = (p.category || '').toLowerCase();
      var desc = (p.description || '').toLowerCase().substring(0, 300);
      var score = 0;
      terms.forEach(function(t) {
        if (name.indexOf(t) !== -1) score += 10;
        if (cat.indexOf(t) !== -1) score += 5;
        if (desc.indexOf(t) !== -1) score += 2;
      });
      return { product: p, score: score };
    }).filter(function(s) { return s.score > 0; })
      .sort(function(a, b) { return b.score - a.score; })
      .slice(0, 8);

    if (scored.length === 0) {
      results.innerHTML = '<div style="padding:20px 0;text-align:center;font-family:Karla,sans-serif;font-size:14px;color:var(--muted,#888)">No products found for "' + q.replace(/</g,'&lt;') + '"</div>';
      return;
    }

    var html = '';
    scored.forEach(function(s) {
      var p = s.product;
      var img = (p.image_urls || '').split(',')[0];
      var price = p.price ? '$' + Number(p.price).toFixed(2) : '';
      html += '<a href='/products/' + (p.slug || ('../product.html?id=' + p.id)) + '" style="display:flex;align-items:center;gap:14px;padding:12px 4px;border-bottom:1px solid var(--border,#eee);text-decoration:none;color:var(--text,#333);transition:background .15s" onmouseover="this.style.background=\'var(--cream,#faf8f5)\'" onmouseout="this.style.background=\'transparent\'">';
      if (img) {
        html += '<div style="width:52px;height:52px;flex-shrink:0;background:var(--cream,#faf8f5);overflow:hidden;border-radius:4px"><img src="' + img + '" alt="" style="width:100%;height:100%;object-fit:cover" loading="lazy"></div>';
      } else {
        html += '<div style="width:52px;height:52px;flex-shrink:0;background:var(--cream,#faf8f5);border-radius:4px;display:flex;align-items:center;justify-content:center;font-size:22px">&#127807;</div>';
      }
      html += '<div style="flex:1;min-width:0">';
      html += '<div style="font-family:Karla,sans-serif;font-size:14px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + (p.name || '').replace(/</g,'&lt;') + '</div>';
      html += '<div style="font-family:Karla,sans-serif;font-size:12px;color:var(--muted,#888);margin-top:2px">' + (p.category || '').replace(/</g,'&lt;') + '</div>';
      html += '</div>';
      if (price) {
        html += '<div style="font-family:Karla,sans-serif;font-size:14px;font-weight:600;color:var(--gold,#b8860b);flex-shrink:0">' + price + '</div>';
      }
      html += '</a>';
    });

    results.innerHTML = html;
  }

  var searchTimer;
  input.addEventListener('input', function() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(doSearch, 150);
  });

  input.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') closeSearch();
    if (e.key === 'Enter') {
      var first = results.querySelector('a');
      if (first) { window.location.href = first.href; }
    }
  });

  closeBtn.addEventListener('click', closeSearch);
  overlay.addEventListener('click', function(e) {
    if (e.target === overlay) closeSearch();
  });

  document.addEventListener('keydown', function(e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
      e.preventDefault();
      if (isOpen) closeSearch(); else openSearch();
    }
    if (e.key === 'Escape' && isOpen) closeSearch();
  });

  var toggle = document.getElementById('searchToggle');
  if (toggle) {
    toggle.addEventListener('click', openSearch);
  }

  var mobileNav = document.getElementById('mobileNav');
  if (mobileNav) {
    var searchLink = document.createElement('a');
    searchLink.href = '#';
    searchLink.innerHTML = '&#128269; Search';
    searchLink.addEventListener('click', function(e) {
      e.preventDefault();
      mobileNav.classList.remove('open');
      openSearch();
    });
    mobileNav.insertBefore(searchLink, mobileNav.firstElementChild.nextSibling);
  }

  loadProducts();
})();
