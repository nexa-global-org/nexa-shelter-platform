/* ========================================
   MAIN.JS
   Refugio · Nexa

   Responsabilidades:
   - Detectar qué página está activa
   - Cargar datos desde Google Sheets
   - Renderizar cards de tienda y mascotas
   - Cache en sessionStorage
   - Estados de carga y error
   - Filtros por gender y size
   - Paginación de 12 mascotas por página
   - Optimización automática de URLs de Cloudinary
======================================== */


/* ========================================
   CACHE
======================================== */

const Cache = {

  /* ——————————————————————————————————————
     Guarda un valor con timestamp
  —————————————————————————————————————— */

  set(key, data) {

    if (!CONFIG.cache.enabled) return;

    sessionStorage.setItem(key, JSON.stringify({
      data,
      timestamp: Date.now()
    }));

  },

  /* ——————————————————————————————————————
     Recupera si no ha expirado
  —————————————————————————————————————— */

  get(key) {

    if (!CONFIG.cache.enabled) return null;

    const raw = sessionStorage.getItem(key);

    if (!raw) return null;

    const { data, timestamp } = JSON.parse(raw);

    const expired =
      Date.now() - timestamp > CONFIG.cache.duration;

    if (expired) {
      sessionStorage.removeItem(key);
      return null;
    }

    CONFIG.helpers.devLog(`[Cache] HIT: ${key}`);

    return data;

  }

};



/* ========================================
   SHOP
======================================== */

const Shop = {

  /* ——————————————————————————————————————
     Contenedor de cards en tienda.html
  —————————————————————————————————————— */

  grid: document.querySelector('.productos-grid'),

  /* ——————————————————————————————————————
     Inicializa si estamos en tienda.html
  —————————————————————————————————————— */

  async init() {

    if (!this.grid) return;

    this.showSkeleton();

    const data = await this.fetchData();

    if (!data.length) {
      this.showError();
      return;
    }

    this.render(data);

  },

  /* ——————————————————————————————————————
     Obtiene datos (cache → red)
  —————————————————————————————————————— */

  async fetchData() {

    const cached = Cache.get('shop');
    if (cached) return cached;

    const data =
      await CONFIG.helpers.fetchJSON(
        CONFIG.endpoints.shop()
      );

    if (data.length) Cache.set('shop', data);

    CONFIG.helpers.devLog('[Shop] Datos:', data);

    return data;

  },

  /* ——————————————————————————————————————
     Renderiza todas las cards
  —————————————————————————————————————— */

  render(products) {

    this.grid.innerHTML =
      products.map((p, i) => this.card(p, i)).join('');

    this.initReveal();

  },

  /* ——————————————————————————————————————
     Template de card individual
  —————————————————————————————————————— */

  card(p, index) {

    /* Mensaje de WhatsApp pre-armado */
    const waMsg = encodeURIComponent(
      `Hola! Quiero consultar sobre: ${p.nombre}`
    );

    const waUrl =
      `https://wa.me/51999999999?text=${waMsg}`;

    return `
      <div class="prod-card" style="--delay: ${index * 80}ms">
        <div class="prod-img-wrap">
          <img
            src="${p.imagen}"
            alt="${p.nombre}"
            loading="lazy"
            onerror="this.style.minHeight='200px';this.style.background='linear-gradient(135deg,#f5f3ff,#ede9f8)';this.removeAttribute('src')"
          >
        </div>
        <div class="prod-body">
          <div class="prod-name">${p.nombre}</div>
          <p class="prod-desc">${p.descripcion}</p>
          <div class="prod-footer">
            <div class="prod-price">
              <span>Desde</span>
              S/ ${p.precio}
            </div>
            <a
              href="${waUrl}"
              class="prod-btn"
              target="_blank"
              rel="noopener"
            >
              Consultar
              <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
                <path d="M2 6.5h9M7 2.5l4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </a>
          </div>
        </div>
      </div>
    `;

  },

  /* ——————————————————————————————————————
     Skeleton mientras carga
  —————————————————————————————————————— */

  showSkeleton() {

    this.grid.innerHTML = Array(4).fill(`
      <div class="prod-card prod-card--skeleton">
        <div class="prod-img-wrap skeleton-box"></div>
        <div class="prod-body">
          <div class="skeleton-line skeleton-line--title"></div>
          <div class="skeleton-line"></div>
          <div class="skeleton-line skeleton-line--short"></div>
          <div class="prod-footer">
            <div class="skeleton-line skeleton-line--price"></div>
            <div class="skeleton-btn"></div>
          </div>
        </div>
      </div>
    `).join('');

  },

  /* ——————————————————————————————————————
     Error si no hay datos
  —————————————————————————————————————— */

  showError() {

    this.grid.innerHTML = `
      <div class="data-error">
        <span>🐾</span>
        <p>No pudimos cargar los productos.<br>Intenta recargar la página.</p>
        <button onclick="location.reload()">Reintentar</button>
      </div>
    `;

  },

  /* ——————————————————————————————————————
     Reveal animado al hacer scroll
  —————————————————————————————————————— */

  initReveal() {

    const cards =
      this.grid.querySelectorAll('.prod-card');

    const obs = new IntersectionObserver((entries) => {

      entries.forEach(entry => {

        if (entry.isIntersecting) {

          const delay =
            entry.target.style.getPropertyValue('--delay') || '0ms';

          setTimeout(() => {
            entry.target.classList.add('visible');
          }, parseInt(delay));

          obs.unobserve(entry.target);

        }

      });

    }, { threshold: 0.08 });

    cards.forEach(card => obs.observe(card));

  }

};


/* ========================================
   PETS
   Campos actualizados: id, name, gender,
   size, age, description, image
======================================== */

const Pets = {

  /* ——————————————————————————————————————
     Contenedor en pets.html / index.html
  —————————————————————————————————————— */

  grid: document.querySelector('.pets-grid'),

  /* ——————————————————————————————————————
     Estado interno
  —————————————————————————————————————— */

  allPets:      [],   /* todos los datos crudos        */
  filtered:     [],   /* resultado después de filtros  */
  currentPage:  1,
  pageSize:     CONFIG.pets.pageSize,

  activeGender: 'all',
  activeSize:   'all',

  /* ——————————————————————————————————————
     Inicializa si hay grid de mascotas
  —————————————————————————————————————— */

  async init() {

    if (!this.grid) return;

    this.showSkeleton();

    const data = await this.fetchData();

    if (!data.length) {
      this.showError();
      return;
    }

    this.allPets  = data;
    this.filtered = data;

    this.renderFilters();
    this.renderPage();
    this.renderPagination();

  },

  /* ——————————————————————————————————————
     Obtiene datos (cache → red)
  —————————————————————————————————————— */

  async fetchData() {

    const cached = Cache.get('pets');
    if (cached) return cached;

    const data =
      await CONFIG.helpers.fetchJSON(
        CONFIG.endpoints.pets()
      );

    if (data.length) Cache.set('pets', data);

    CONFIG.helpers.devLog('[Pets] Datos:', data);

    return data;

  },

  /* ——————————————————————————————————————
     Calcula valores únicos de gender y size
     para construir los botones de filtro
  —————————————————————————————————————— */

  getUniqueValues(field) {

    const vals = this.allPets
      .map(p => p[field])
      .filter(Boolean);

    return [...new Set(vals)];

  },

  /* ——————————————————————————————————————
     Renderiza la barra de filtros
  —————————————————————————————————————— */

  renderFilters() {

    const container = document.querySelector('.pets-filters');
    if (!container) return;

    const genders = this.getUniqueValues('gender');
    const sizes   = this.getUniqueValues('size');

    /* Etiquetas amigables para tamaño */
    const sizeLabel = {
      small:  'Pequeño',
      medium: 'Mediano',
      large:  'Grande',
      /* fallback: devuelve el valor tal cual capitalizado */
    };

    const genderLabel = {
      macho:  '♂ Macho',
      female: '♀ Hembra',
      hembra: '♀ Hembra',
      male:   '♂ Macho',
    };

    const genderBtns = [
      `<button class="filter-btn filter-btn--gender active" data-gender="all">Todos</button>`,
      ...genders.map(g => `
        <button class="filter-btn filter-btn--gender" data-gender="${g}">
          ${genderLabel[g.toLowerCase()] ?? g}
        </button>
      `)
    ].join('');

    const sizeBtns = [
      `<button class="filter-btn filter-btn--size active" data-size="all">Todos</button>`,
      ...sizes.map(s => `
        <button class="filter-btn filter-btn--size" data-size="${s}">
          ${sizeLabel[s.toLowerCase()] ?? s}
        </button>
      `)
    ].join('');

    container.innerHTML = `
      <div class="filters-group">
        <span class="filter-label">Género</span>
        <div class="filter-btns">${genderBtns}</div>
      </div>
      <div class="filters-group">
        <span class="filter-label">Tamaño</span>
        <div class="filter-btns">${sizeBtns}</div>
      </div>
    `;

    /* Eventos de filtro — género */
    container.querySelectorAll('.filter-btn--gender').forEach(btn => {
      btn.addEventListener('click', () => {

        container.querySelectorAll('.filter-btn--gender')
          .forEach(b => b.classList.remove('active'));

        btn.classList.add('active');
        this.activeGender = btn.dataset.gender;
        this.applyFilters();

      });
    });

    /* Eventos de filtro — tamaño */
    container.querySelectorAll('.filter-btn--size').forEach(btn => {
      btn.addEventListener('click', () => {

        container.querySelectorAll('.filter-btn--size')
          .forEach(b => b.classList.remove('active'));

        btn.classList.add('active');
        this.activeSize = btn.dataset.size;
        this.applyFilters();

      });
    });

  },

  /* ——————————————————————————————————————
     Aplica filtros activos y re-renderiza
  —————————————————————————————————————— */

  applyFilters() {

    this.filtered = this.allPets.filter(p => {

      const genderMatch =
        this.activeGender === 'all' ||
        p.gender?.toLowerCase() === this.activeGender.toLowerCase();

      const sizeMatch =
        this.activeSize === 'all' ||
        p.size?.toLowerCase() === this.activeSize.toLowerCase();

      return genderMatch && sizeMatch;

    });

    this.currentPage = 1;
    this.renderPage();
    this.renderPagination();

    /* Scroll suave al inicio del grid */
    this.grid.scrollIntoView({ behavior: 'smooth', block: 'start' });

  },

  /* ——————————————————————————————————————
     Renderiza solo las cards de la página
     actual usando el array `filtered`
  —————————————————————————————————————— */

  renderPage() {

    const start = (this.currentPage - 1) * this.pageSize;
    const end   = start + this.pageSize;
    const page  = this.filtered.slice(start, end);

    if (!page.length) {
      this.grid.innerHTML = `
        <div class="data-error">
          <span>🔍</span>
          <p>No encontramos mascotas con ese filtro.<br>Prueba con otra combinación.</p>
        </div>
      `;
      return;
    }

    this.grid.innerHTML = page.map((p, i) => this.card(p, i)).join('');
    this.initReveal();

  },

  /* ——————————————————————————————————————
     Template de card individual

     Campos: id, name, gender, size, age,
             description, image
  —————————————————————————————————————— */

  card(p, index) {

    /* Optimización automática de Cloudinary */
    const imgSrc = CONFIG.helpers.optimizeImage(p.image);

    /* Ícono de género */
    const genderLower = p.gender?.toLowerCase();
    const genderIcon  =
      (genderLower === 'macho' || genderLower === 'male') ? '♂' : '♀';

    const genderClass =
      (genderLower === 'macho' || genderLower === 'male') ? 'male' : 'female';

    /* Etiqueta de tamaño */
    const sizeLabels = {
      small:  'Pequeño',
      medium: 'Mediano',
      large:  'Grande',
    };
    const sizeLabel =
      sizeLabels[p.size?.toLowerCase()] ?? p.size ?? '';

    /* Mensaje de WhatsApp pre-armado */
    const waMsg = encodeURIComponent(
      `Hola! Me interesa adoptar a ${p.name} 🐾`
    );

    const waUrl =
      `https://wa.me/51999999999?text=${waMsg}`;

    return `
      <article class="pet-adopt-card" style="--delay: ${index * 80}ms">
        <div class="pet-adopt-img-wrap">
          <img
            src="${imgSrc}"
            alt="${p.name}"
            loading="lazy"
            onerror="this.style.background='linear-gradient(135deg,#f5f3ff,#ede9f8)';this.removeAttribute('src')"
          >
          <span class="pet-adopt-gender ${genderClass}">
            ${genderIcon} ${p.gender}
          </span>
        </div>
        <div class="pet-adopt-body">
          <div class="pet-adopt-meta">
            <h3 class="pet-adopt-name">${p.name}</h3>
            <span class="pet-adopt-age">${p.age}</span>
          </div>
          ${sizeLabel ? `<span class="pet-adopt-size">${sizeLabel}</span>` : ''}
          <p class="pet-adopt-desc">${p.description}</p>
          <a
            href="${waUrl}"
            class="pet-adopt-btn"
            target="_blank"
            rel="noopener"
          >
            Quiero adoptarme
            <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
              <path d="M2 6.5h9M7 2.5l4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </a>
        </div>
      </article>
    `;

  },

  /* ——————————————————————————————————————
     Renderiza la paginación tipo e-commerce:
     ← [1] [2] [3] ... [N] →
  —————————————————————————————————————— */

  renderPagination() {

    const container = document.querySelector('.pets-pagination');
    if (!container) return;

    const totalPages = Math.ceil(this.filtered.length / this.pageSize);

    /* Oculta paginación si todo cabe en una página */
    if (totalPages <= 1) {
      container.innerHTML = '';
      return;
    }

    const current = this.currentPage;

    /* Genera el rango de páginas visibles con elipsis */
    const pages = this.pageRange(current, totalPages);

    const prevDisabled = current === 1          ? 'disabled' : '';
    const nextDisabled = current === totalPages ? 'disabled' : '';

    container.innerHTML = `
      <div class="pagination">

        <button
          class="pagination-arrow"
          data-page="${current - 1}"
          ${prevDisabled}
          aria-label="Página anterior"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M10 3L5 8l5 5" stroke="currentColor" stroke-width="1.8"
              stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>

        ${pages.map(p =>
          p === '…'
            ? `<span class="pagination-ellipsis">…</span>`
            : `<button
                class="pagination-num ${p === current ? 'active' : ''}"
                data-page="${p}"
                aria-label="Página ${p}"
                ${p === current ? 'aria-current="page"' : ''}
               >${p}</button>`
        ).join('')}

        <button
          class="pagination-arrow"
          data-page="${current + 1}"
          ${nextDisabled}
          aria-label="Página siguiente"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M6 3l5 5-5 5" stroke="currentColor" stroke-width="1.8"
              stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>

        <span class="pagination-info">
          ${(current - 1) * this.pageSize + 1}–${Math.min(current * this.pageSize, this.filtered.length)}
          de ${this.filtered.length} mascotas
        </span>

      </div>
    `;

    /* Eventos de paginación */
    container.querySelectorAll('[data-page]').forEach(btn => {
      if (btn.hasAttribute('disabled')) return;

      btn.addEventListener('click', () => {
        const page = parseInt(btn.dataset.page);
        if (page < 1 || page > totalPages) return;

        this.currentPage = page;
        this.renderPage();
        this.renderPagination();

        /* Scroll al inicio de la sección de mascotas */
        document.querySelector('.productos-section')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });

      });
    });

  },

  /* ——————————————————————————————————————
     Genera el array de páginas con elipsis:
     [1, 2, 3, '…', 8] ó [1, '…', 4, 5, 6, '…', 9]
  —————————————————————————————————————— */

  pageRange(current, total) {

    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }

    const pages = [];
    const delta = 1; /* páginas a cada lado del current */

    const rangeStart = Math.max(2, current - delta);
    const rangeEnd   = Math.min(total - 1, current + delta);

    pages.push(1);

    if (rangeStart > 2)        pages.push('…');

    for (let i = rangeStart; i <= rangeEnd; i++) pages.push(i);

    if (rangeEnd < total - 1)  pages.push('…');

    pages.push(total);

    return pages;

  },

  /* ——————————————————————————————————————
     Skeleton mientras carga
  —————————————————————————————————————— */

  showSkeleton() {

    this.grid.innerHTML = Array(6).fill(`
      <article class="pet-adopt-card pet-adopt-card--skeleton">
        <div class="pet-adopt-img-wrap skeleton-box"></div>
        <div class="pet-adopt-body">
          <div class="skeleton-line skeleton-line--title"></div>
          <div class="skeleton-line"></div>
          <div class="skeleton-line skeleton-line--short"></div>
          <div class="skeleton-btn"></div>
        </div>
      </article>
    `).join('');

  },

  /* ——————————————————————————————————————
     Error si no hay datos
  —————————————————————————————————————— */

  showError() {

    this.grid.innerHTML = `
      <div class="data-error">
        <span>🐾</span>
        <p>No pudimos cargar las mascotas.<br>Intenta recargar la página.</p>
        <button onclick="location.reload()">Reintentar</button>
      </div>
    `;

  },

  /* ——————————————————————————————————————
     Reveal animado al hacer scroll
  —————————————————————————————————————— */

  initReveal() {

    const cards =
      this.grid.querySelectorAll('.pet-adopt-card');

    const obs = new IntersectionObserver((entries) => {

      entries.forEach(entry => {

        if (entry.isIntersecting) {

          const delay =
            entry.target.style.getPropertyValue('--delay') || '0ms';

          setTimeout(() => {
            entry.target.classList.add('visible');
          }, parseInt(delay));

          obs.unobserve(entry.target);

        }

      });

    }, { threshold: 0.08 });

    cards.forEach(card => obs.observe(card));

  }

};


/* ========================================
   INIT
   Se ejecuta cuando el DOM está listo
======================================== */

document.addEventListener('DOMContentLoaded', () => {

  CONFIG.helpers.devLog('[Main] Iniciando módulos...');

  Shop.init();
  Pets.init();

});