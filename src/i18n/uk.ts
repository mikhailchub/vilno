import type { Dictionary } from './en';

// Translated against the shape `en.ts` defines. Any key `en` has that this file omits, adds
// beyond, or nests differently is a `typecheck` failure — there is no `uk` copy of the
// structure to keep in sync by hand (§9.1).
export const uk: Dictionary = {
  errors: {
    VALIDATION_FAILED: 'Деякі поля потребують виправлення.',
    TITLE_INVALID: 'Потрібна назва довжиною від 1 до 100 символів.',
    NOT_ALIGNED: 'Бронювання починається і закінчується рівно на півгодині.',
    DURATION_INVALID: 'Бронювання триває від 30 хвилин до 4 годин.',
    OUTSIDE_WORKING_HOURS: 'Бронювання має вміщатися в один робочий день, з 09:00 до 19:00.',
    IN_THE_PAST: 'Цей слот уже почався. Оберіть пізніший.',
    SLOT_TAKEN: 'Цей слот щойно заброньював хтось інший. Сітка вже показує його як зайнятий.',
    ROOM_NOT_FOUND: 'Цієї кімнати більше немає.',
    BOOKING_NOT_FOUND: 'Це бронювання вже скасовано.',
    RANGE_TOO_LARGE: 'Цей діапазон дат завеликий.',
    EMAIL_TAKEN: 'Ця електронна адреса вже зареєстрована.',
    INVALID_CREDENTIALS: 'Неправильна електронна адреса або пароль.',
    UNAUTHENTICATED: 'Сесія завершилася. Увійдіть ще раз.',
    FORBIDDEN: 'У цьому запиті відмовлено.',
    EMAIL_NOT_VERIFIED: 'Підтвердьте електронну адресу, щоб продовжити.',
    VERIFICATION_INVALID: 'Це посилання для підтвердження більше не дійсне.',
    TOO_MANY_REQUESTS: 'Забагато спроб. Зачекайте і спробуйте ще раз.',
    INTERNAL_ERROR: 'Щось пішло не так на нашому боці.',
  },

  common: {
    language: 'Мова',
  },

  home: {
    eyebrow: 'Vilno · кімнати',
    tagline: 'Переговорні кімнати без драми. Забронюйте місце для розмови, якій воно потрібне.',
    createAccount: 'Створити акаунт',
    signIn: 'Увійти',
  },

  auth: {
    login: {
      eyebrow: 'З поверненням',
      title: 'Вхід у Vilno',
      submit: 'Увійти',
      pending: 'Вхід…',
    },
    register: {
      eyebrow: 'Місце для доброї роботи',
      title: 'Створення акаунту',
      submit: 'Створити акаунт',
      pending: 'Створення акаунту…',
    },
    name: 'Ім’я',
    email: 'Електронна пошта',
    password: 'Пароль',
    genericError: 'Щось пішло не так. Спробуйте ще раз.',
    unreachable: 'Не вдалося з’єднатися з Vilno. Спробуйте ще раз.',
    newToVilno: 'Вперше у Vilno?',
    createAccountLink: 'Створити акаунт',
    alreadyHaveAccount: 'Вже маєте акаунт?',
    signInLink: 'Увійти',
  },

  booking: {
    newBooking: 'Нове бронювання',
    bookSlot: (day, start, end) => `Забронювати ${day}, ${start}–${end}`,
    weekFullyBooked: 'Цей тиждень повністю заброньовано',
    dialogTitle: 'Нове бронювання',
    room: 'Кімната',
    day: 'День',
    from: 'З',
    to: 'До',
    dayFull: (label) => `${label} — немає вільних слотів`,
    title: 'Назва',
    titlePlaceholder: 'Про що ця зустріч?',
    submit: 'Забронювати',
    submitting: 'Бронювання…',
    cancel: 'Скасувати',
    dismiss: 'Прибрати',
    created: (title, day, start, end) => `Заброньовано «${title}» на ${day}, ${start}–${end}`,
    unreachable: 'Не вдалося з’єднатися з Vilno. Спробуйте ще раз.',
    cancelDialogTitle: 'Скасування бронювання',
    yourTime: 'Ваш час',
    officeTime: 'Час офісу',
    cancelWarning: 'Цю дію не можна скасувати.',
    keepBooking: 'Залишити',
    cancelBooking: 'Скасувати',
    cancelling: 'Скасування…',
    cancelled: (title) => `Скасовано «${title}»`,
  },

  schedule: {
    // Скорочення днів тижня в українській пишуться з малої літери — так само рівно, як «Mon»
    // в англійській, і незалежно від того, яку версію CLDR несе середовище виконання.
    dayName: (weekday) => ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'нд'][weekday - 1] ?? '',
    rooms: 'Кімнати',
    availableRooms: 'Доступні кімнати',
    seats: 'Місць',
    expandRooms: 'Розгорнути кімнати',
    collapseRooms: 'Згорнути кімнати',
    collapseBlocked: 'Щоб згорнути, спершу очистіть фільтр',
    allCapacities: 'Будь-яка місткість',
    clearFilter: 'Очистити фільтр',
    filteredRooms: (visible, total, capacity) =>
      `${visible} із ${total} кімнат мають ${capacity}+ місць`,
    noFilteredRooms: (capacity) => `Немає кімнат на ${capacity}+ місць`,
    roomsUnavailable: 'Кімнати недоступні',
    noConfiguredRooms: 'Жодної переговорної кімнати ще не налаштовано.',
    roomMeta: (floor, capacity) => `поверх ${floor} · ${capacity} місць`,
    preparingSchedule: 'Готуємо ваш локальний розклад',
    detectingTimeZone: 'Визначаємо ваш часовий пояс…',
    timesIn: 'Час за поясом',
    officeHours: 'офіс 09:00–19:00',
    offsetChanges: 'Протягом цього тижня зсув поясу міняється; кожен такий день позначено.',
    previousWeek: 'Попередній тиждень',
    nextWeek: 'Наступний тиждень',
    thisWeek: 'Цей тиждень',
    calendarNavigation: 'Навігація тижнями календаря',
    weekLabel: (week, range) => `${week} · ${range}`,
    noBookings: 'Цього тижня немає бронювань',
    roomIsFree: (room) => `${room} вільна з 09:00 до 19:00 щодня.`,
    chooseSlot: 'Оберіть слот, щоб почати.',
    scheduleError: 'Не вдалося завантажити розклад',
    scheduleErrorDetail: 'Сервер не відповів. Ваша сесія все ще активна — нічого не втрачено.',
    tryAgain: 'Спробувати ще раз',
    bookingLabel: (title, author, start, end) =>
      `${title}, заброньовано ${author}, з ${start} до ${end}`,
    cancelableBookingLabel: (title, start, end) =>
      `${title}, ваше бронювання, з ${start} до ${end}. Натисніть, щоб скасувати.`,
    shiftedDayLabel: (shift) => (shift > 0 ? 'плюс один день' : 'мінус один день'),
    myBookings: 'Мої бронювання',
    dayViewToggle: 'Вигляд дня',
    weekViewToggle: 'Вигляд тижня',
    previousDay: 'Попередній день',
    nextDay: 'Наступний день',
  },

  myBookings: {
    eyebrow: 'Ваші бронювання',
    title: 'Мої бронювання',
    backToSchedule: 'До розкладу',
    tabsLabel: 'Розділи бронювань',
    tabLabel: (scope) => (scope === 'upcoming' ? 'Майбутні' : 'Минулі'),
    loadingRows: 'Завантажуємо ваші бронювання',
    empty: (scope) =>
      scope === 'upcoming' ? 'Немає майбутніх бронювань' : 'Немає минулих бронювань',
    emptyDetail: (scope) =>
      scope === 'upcoming'
        ? 'Забронюйте кімнату, і вона з’явиться тут.'
        : 'Бронювання переходять сюди, щойно завершаться.',
    goToSchedule: 'Перейти до розкладу',
    rowLabel: (title, room, day, time) => `${title}, ${room}, ${day}, ${time}`,
    cancel: 'Скасувати',
    loadMore: 'Завантажити ще',
    loadingMore: 'Завантаження…',
    loadMoreFailed: 'Не вдалося завантажити ще бронювання. Спробуйте ще раз.',
    loadFailed: 'Не вдалося завантажити ваші бронювання',
    loadFailedDetail: 'Сервер не відповів. Ваша сесія все ще активна — нічого не втрачено.',
  },
};
