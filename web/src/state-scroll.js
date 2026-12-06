// ===== Поведение sticky-панелей при скролле =====
// Вкладки (sticky top-[8px]) остаются видимыми, карточка выбора пользователя
// прилипает под ними (top = высота панели вкладок + 8px отступ) и сжимается:
// при прокрутке видны только сабселект пользователя и тумблер «Включен».
export const ScrollState = () => ({
    // Высота sticky-панели вкладок (px) — карточка пользователя прилипает под неё
    tabsHeight: 0,
    // Отступ сверху для вкладок (совпадает с top-[8px] в main.html)
    tabsTopOffset: 8,
    // Карточка пользователя схлопнута (виден только сабселект + тумблер)
    usersCardCollapsed: false,

    _scrollInitialized: false,

    // Меряем реальную высоту панели вкладок: она зависит от темы/переводов/ширины экрана.
    measureTabsHeight() {
        const bar = document.getElementById('tabs-bar');
        if (!bar) return;
        this.tabsHeight = bar.getBoundingClientRect().height;
    },

    initScrollListeners() {
        if (this._scrollInitialized) return;
        this._scrollInitialized = true;

        this.measureTabsHeight();
        window.addEventListener('resize', () => this.measureTabsHeight());

        window.addEventListener('scroll', () => {
            // Схлопываем карточку, когда прокрутили больше высоты панели вкладок + отступ
            this.usersCardCollapsed = window.scrollY > this.tabsHeight + this.tabsTopOffset;
        }, { passive: true });
    },
});