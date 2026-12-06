// web/src/app.js
// Точка входа esbuild. Единственное место, где перечислены все стейты.
// Сборка: task js → web/static/app.min.js
// Новый state-*.js добавлять сюда (named import + ...State() в мерж).

import './api.js';   // side-effect: гарантирует загрузку apiGet/apiPost до стейтов

import { FormatHelpers } from './format.js';

import { AuthState } from './state-auth.js';
import { StatusState } from './state-status.js';
import { DefaultsState } from './state-defaults.js';
import { UsersState } from './state-users.js';
import { ExtraState } from './state-extra.js';
import { ScheduleState } from './state-schedule.js';
import { SettingsState } from './state-settings.js';
import { LogsState } from './state-logs.js';
import { ManualState } from './state-manual.js';
import { ActivityState } from './state-activity.js';
import { RefreshState } from './state-refresh.js';
import { ThemeState } from './state-theme.js';
import { ScrollState } from './state-scroll.js';

document.addEventListener('alpine:init', () => {
    Alpine.data('app', () => ({
        ...AuthState(),
        ...StatusState(),
        ...DefaultsState(),
        ...UsersState(),
        ...ExtraState(),
        ...ScheduleState(),
        ...SettingsState(),
        ...LogsState(),
        ...ManualState(),
        ...ActivityState(),
        ...RefreshState(),
        ...ThemeState(),
        ...ScrollState(),
        ...FormatHelpers(),

        tab: localStorage.getItem('activeTab') || 'status',

        statusMsg: '',
        error: '',
        savingToday: false,
        savingSchedule: false,
        menuOpen: false,

        // Колбэк от мобильного клиента: ?pc_back=<url> — куда вернуться при «Сменить сервер».
        // Клиент делает window.location.assign(`http://${ip}:${port}/?pc_back=${back}`).
        pcBackUrl: new URLSearchParams(window.location.search).get('pc_back') || '',

        async loadData() {
            this.initTheme();
            await this.loadSettings();
            await this.loadUsers();

            await this.loadGlobal();
            await this.loadLogDates();

            if (this.selectedUser) {
                await this.loadUserData();
                this.initActivity();
            }

            this.initResumeListeners(); // один раз: poll + триггеры просыпания WebView
            this.initSliderHideObserver(); // прячет ползунки под sticky-шапкой (мобильные WebView)
            this.initScrollListeners(); // sticky-панели: карточка пользователя сжимается при скролле
        },

        // На мобильных WebView нативные <input type="range"> рендерятся поверх CSS-элементов,
        // и z-index их не «запирает». Поэтому прячем ползунки, когда они уходят под sticky-шапку.
        initSliderHideObserver() {
            const sticky = document.querySelector('.sticky.top-0');
            if (!sticky) return;
            const sliders = document.querySelectorAll('.dual-range-thumb');
            if (!sliders.length) return;

            const update = () => {
                const stickyBottom = sticky.getBoundingClientRect().bottom;
                sliders.forEach(el => {
                    const r = el.getBoundingClientRect();
                    // Прячем, если верх ползунка ушёл под нижний край sticky-шапки
                    const hidden = r.top < stickyBottom && r.bottom > 0;
                    el.style.visibility = hidden ? 'hidden' : '';
                });
            };

            window.addEventListener('scroll', update, { passive: true });
            window.addEventListener('resize', update);
            // Первый прогон после отрисовки
            requestAnimationFrame(update);
        },

        showStatus(msg) {
            this.statusMsg = msg;
            setTimeout(() => this.statusMsg = '', 3000);
        },

        switchTab(newTab) {
            this.tab = newTab;
            localStorage.setItem('activeTab', newTab);

            // На мобильных WebView позиция скролла «запоминается» между вкладками —
            // сбрасываем её при переключении, чтобы новая вкладка открывалась сверху.
            window.scrollTo(0, 0);

            if (newTab === 'users' && this.selectedUser) {
                this.loadUserData();
                this.initActivity();
            }
        },
        switchServer() {
            if (this.pcBackUrl) {
                window.location.assign(this.pcBackUrl);
            } else {
                window.location.assign('http://tauri.localhost');
            }
        },

        // true на тач-устройствах (мобильные, планшеты), false на десктопе
        isCoarsePointer() {
            return window.matchMedia('(pointer: coarse)').matches;
        },

        goToUsersTab() {
            this.switchTab('users');
        },

        goToScheduleTab() {
            this.switchTab('schedule');
        },

        // Переход к расписанию активного пользователя с якорем на блок «Расписание и лимиты на сегодня».
        // Вызывается из вкладки Статус (ссылка «Режим работы» и кнопка «По расписанию»).
        goToScheduleForActiveUser() {
            const user = this.users.find(u => u.username === this.global.current_user);
            if (user && user.sid !== this.selectedUser) {
                this.selectedUser = user.sid;
            }
            this.switchTab('users');
            // Дожидаемся, пока x-if отрисует блоки, затем скроллим к якорю.
            // requestAnimationFrame может сработать раньше, чем Alpine обновит DOM,
            // поэтому используем setTimeout с запасом.
            setTimeout(() => {
                const el = document.getElementById('schedule-anchor');
                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 100);
        },
    }));
});