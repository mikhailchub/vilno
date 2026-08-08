import type { Dictionary } from './en';

// Translated against the shape `en.ts` defines. Any key `en` has that this file omits, adds
// beyond, or nests differently is a `typecheck` failure — there is no `uk` copy of the
// structure to keep in sync by hand (§9.1).

/**
 * Ukrainian counts in three forms where English counts in two, so every place a number meets
 * a noun in this dictionary picks the form rather than assuming the plural: 1 непрочитане,
 * 2–4 непрочитані, everything else непрочитаних, with the teens taking the last form
 * whatever their final digit says.
 */
function countForm(count: number, one: string, few: string, many: string): string {
  const lastTwo = Math.abs(count) % 100;
  const last = lastTwo % 10;
  if (lastTwo >= 11 && lastTwo <= 14) return many;
  if (last === 1) return one;
  if (last >= 2 && last <= 4) return few;
  return many;
}

// A refusal names its dates by weekday, and a sentence does not open with a digit. Both
// tables are closed: twelve is MAX_SERIES_OCCURRENCES, and there are seven weekdays.
const COUNT_WORDS = [
  'Один',
  'Два',
  'Три',
  'Чотири',
  'П’ять',
  'Шість',
  'Сім',
  'Вісім',
  'Дев’ять',
  'Десять',
  'Одинадцять',
  'Дванадцять',
];

/** Genitive plural, which is the case that follows «з тих». Indexed by ISO weekday. */
const WEEKDAY_PLURALS = [
  'понеділків',
  'вівторків',
  'серед',
  'четвергів',
  'п’ятниць',
  'субот',
  'неділь',
];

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
    NOTIFICATION_NOT_FOUND: 'Цього сповіщення вже немає.',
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
    navigation: 'Розділи',
    schedule: 'Розклад',
    myBookings: 'Мої бронювання',
    myBookingsShort: 'Бронювання',
    signOut: 'Вийти',
    signingOut: 'Вихід…',
  },

  home: {
    eyebrow: 'Vilno · кімнати',
    tagline: 'Переговорні кімнати без драми. Забронюйте місце для розмови, якій воно потрібне.',
    createAccount: 'Створити акаунт',
    signIn: 'Увійти',
  },

  notFound: {
    eyebrow: 'Vilno · 404',
    title: 'Такої сторінки немає',
    detail: 'Можливо, в адресі помилка, або кімнати, на яку вона вказувала, вже немає.',
    back: 'До розкладу',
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

    repeatWeekly: 'Повторювати щотижня',
    times: 'Разів',
    seriesSummary: (weekday, first, last) => `${weekday} · ${first} → ${last}`,
    submitSeries: (count) => `Забронювати ${count} ${countForm(count, 'раз', 'рази', 'разів')}`,
    createdSeries: (count) =>
      `Створено ${count} ${countForm(count, 'бронювання', 'бронювання', 'бронювань')}`,
    seriesTaken: (count, weekday) =>
      `${COUNT_WORDS[count - 1] ?? count} з тих ${WEEKDAY_PLURALS[weekday - 1] ?? ''} ` +
      `${count === 1 ? 'зайнятий' : 'зайняті'}. Нічого не заброньовано.`,
    seriesRace: 'Хтось зайняв слот, поки ви думали. Спробуйте ще раз.',
    seriesOutsideHours: 'Деякі з цих дат не потрапляють у робочі години.',
    conflictLine: (date, time, title) =>
      title === null ? `${date} · ${time}` : `${date} · ${time} — ${title}`,
    cancelScope: 'Що скасувати',
    cancelScopeOne: 'Тільки це',
    cancelScopeSeries: (count) =>
      count === 1
        ? 'Це і одне наступне'
        : `Це і ${count} ${countForm(count, 'наступне', 'наступні', 'наступних')}`,
    cancelSeries: (count) =>
      `Скасувати ${count} ${countForm(count, 'бронювання', 'бронювання', 'бронювань')}`,
    cancelledSeries: (count) =>
      `Скасовано ${count} ${countForm(count, 'бронювання', 'бронювання', 'бронювань')}`,
  },

  verify: {
    band: {
      text: 'Підтвердьте пошту, щоб бронювати.',
      open: 'Відкрити посилання',
      resend: 'Надіслати ще',
      cooldown: (seconds) => `Ще раз через ${seconds} с`,
      resent: 'Нове посилання — у смузі.',
      tooSoon: 'Зачекайте хвилину, перш ніж просити ще.',
      unreachable: 'Не вдалося з’єднатися з Vilno. Спробуйте ще раз.',
    },
    eyebrow: 'Vilno · акаунт',
    confirmTitle: 'Підтвердження пошти',
    confirmLedeBefore: 'Це підтвердить',
    confirmLedeAfter: 'і поверне вас до розкладу.',
    confirm: 'Підтвердити',
    confirming: 'Підтвердження…',
    expiredTitle: 'Посилання застаріло',
    expiredLede: 'Посилання живе годину. Нічого не втрачено — попросіть нове.',
    sendNewLink: 'Надіслати нове',
    signIn: 'Увійти',
    confirmed: 'Пошту підтверджено.',
    blocked: 'Спершу підтвердьте пошту.',
    blockedAction: 'Надіслати посилання ще раз',
  },

  notifications: {
    label: 'Сповіщення',
    unreadLabel: (unread) =>
      `Сповіщення, ${unread} ${countForm(unread, 'непрочитане', 'непрочитані', 'непрочитаних')}`,
    title: 'Сповіщення',
    empty: 'Сповіщень немає.',
    // «Кімнату Аїд одразу зайнято», а не «Аїд одразу зайнята»: назви кімнат не відмінюються
    // і мають різний рід, тому предикат стосується слова «кімнату», а не назви.
    endsNext: (title, time, room) =>
      `${title} завершується о ${time} — кімнату ${room} одразу зайнято.`,
    meta: (room, time, who) => `${room} · ${time} · ${who}`,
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
    bookingLabel: (title, author, start, end, weekly) =>
      `${title}, заброньовано ${author}, з ${start} до ${end}${weekly ? ', щотижня' : ''}`,
    cancelableBookingLabel: (title, start, end, weekly) =>
      `${title}, ваше бронювання, з ${start} до ${end}${weekly ? ', щотижня' : ''}. ` +
      'Натисніть, щоб скасувати.',
    shiftedDayLabel: (shift) => (shift > 0 ? 'плюс один день' : 'мінус один день'),
    viewSwitch: 'Вигляд сітки',
    viewWeek: 'Тиждень',
    viewDay: 'День',
    dayViewToggle: 'Вигляд дня',
    weekViewToggle: 'Вигляд тижня',
    previousDay: 'Попередній день',
    nextDay: 'Наступний день',
  },

  myBookings: {
    eyebrow: 'Ваші бронювання',
    title: 'Мої бронювання',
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
    seriesPosition: (position, total) => `Входження ${position} з ${total}, щотижня`,
    seriesMember: 'Частина щотижневої серії',
    loadMore: 'Завантажити ще',
    loadingMore: 'Завантаження…',
    loadMoreFailed: 'Не вдалося завантажити ще бронювання. Спробуйте ще раз.',
    loadFailed: 'Не вдалося завантажити ваші бронювання',
    loadFailedDetail: 'Сервер не відповів. Ваша сесія все ще активна — нічого не втрачено.',
  },
};
