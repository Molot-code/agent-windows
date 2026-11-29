// web/src/state-theme.js
// Тёмная тема: детект системной темы + ручной переключатель (localStorage).
// Логика: при первом заходе берём системную тему (prefers-color-scheme).
// Если пользователь переключил тумблер — запоминаем выбор и используем его.
// Если выбор не сделан — продолжаем следить за системной темой.

export const ThemeState = () => ({
    isDark: false,

    initTheme() {
        const saved = localStorage.getItem('theme');
        if (saved === 'dark') {
            this.isDark = true;
        } else if (saved === 'light') {
            this.isDark = false;
        } else {
            // Нет сохранённого выбора — берём системную тему
            this.isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        }
        this.applyTheme();

        // Если пользователь не переключал вручную — следим за системной темой
        if (!saved) {
            window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
                const current = localStorage.getItem('theme');
                if (!current) {
                    this.isDark = e.matches;
                    this.applyTheme();
                }
            });
        }
    },

    toggleTheme() {
        this.isDark = !this.isDark;
        localStorage.setItem('theme', this.isDark ? 'dark' : 'light');
        this.applyTheme();
    },

    applyTheme() {
        if (this.isDark) {
            document.documentElement.classList.add('dark');
        } else {
            document.documentElement.classList.remove('dark');
        }
    }
});
