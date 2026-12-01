# Photoshop Tool

[![Check toolbox](https://github.com/NasaatR/Photoshop_Tool/actions/workflows/check.yml/badge.svg?branch=develop)](https://github.com/NasaatR/Photoshop_Tool/actions/workflows/check.yml)
![Version](https://img.shields.io/badge/version-v2.9%20(2.9.0)-222222)
![Photoshop](https://img.shields.io/badge/Photoshop-26.9%2B%20UXP%20v5-222222)
![Dependencies](https://img.shields.io/badge/dependencies-0-222222)
[![License: MIT](https://img.shields.io/badge/license-MIT-222222)](LICENSE)

Модульный UXP-плагин для Adobe Photoshop от NasaatR: экспорт и копирование PNG в полном разрешении одним кликом, извлечение Smart Area с мягкой маской, быстрое сохранение слоёного PSD, шаги выделения и недеструктивные команды слоёв. Все 14 команд используют единый реестр, блокировку повторного запуска, систему настроек и журнал диагностики.

[English documentation](README.md)

## Установка

**Актуальная сборка (v2.9 / native 2.9.0):** [Скачать Photoshop-Tool-v2.9.ccx](https://github.com/NasaatR/Photoshop_Tool/raw/refs/heads/develop/dist/Photoshop-Tool-v2.9.ccx) · [SHA-256](dist/SHA256SUMS.txt)

1. Закрой Photoshop, дважды нажми `Photoshop-Tool-v2.9.ccx` и подтверди установку/обновление в Creative Cloud Desktop (если плагин подключён через UDT — сначала выгрузи).
2. Открой Photoshop → **Plugins → Photoshop Tool → Photoshop Tool**.
3. Подтверди разрешения на файлы (`fullAccess`) и буфер (`readAndWrite`). Папка экспорта определяется по пути сохранённого PSD автоматически без диалога выбора.

ID плагина `com.nasaat.pngrelay`, ID команд и прежние ключи настроек сохранены для бесшовного обновления с PNG Relay. Код и `.ccx` находятся в ветке `develop` (`main` не меняется).

## Возможности и инструменты

| Секция | Инструмент (кнопка) | По умолчанию | Поведение |
| --- | --- | --- | --- |
| **Export & copy** | **PNG + Copy** | Видна | Lossless PNG (8/16 бит) рядом с PSD в полном разрешении + копирование видимой композиции. |
| **Export & copy** | **Copy** | Видна | Копирует всю видимую композицию одной картинкой (игнорируя выделение и выбранный слой). Без сохранения файлов; работает в несохранённом документе. |
| **Export & copy** | **Smart Area** | Видна | Выделение (или весь холст) → новый Smart Object с однократной запечённой маской (`Feather = 0`) → открыть содержимое → PNG + копирование. |
| **Export & copy** | **Quick PSD** | Видна | Сохраняет локальное изображение как слоёный PSD рядом с оригиналом с нумерацией при совпадении имён и продолжает работу в нём (существующий PSD/PSB сохраняется на месте). |
| **Export & copy** | **PNG only** | Скрыта | Сохранение PNG без перезаписи буфера обмена; работает даже при выключенном Export Clipboard. |
| **Area & transform** | **Fill Layer** | Видна | Пропорционально масштабирует и центрирует один слой по холсту за один шаг Undo без растрирования. |
| **Area & transform** | **Expand Selection** | Видна | Расширяет текущее пиксельное выделение наружу (`1–500 px`, по умолчанию `8 px`) в один шаг истории. |
| **Area & transform** | **Contract Selection** (`Contract`) | Скрыта | Сжимает пиксельное выделение внутрь (`1–500 px`, по умолчанию `8 px`). Включается в **Buttons** или запускается из палитры команд. |
| **Area & transform** | **Camera Raw** | Видна | Оборачивает выбранные слои (или сводную видимых) в Smart Object и открывает Camera Raw как Smart Filter. |
| **Area & transform** | **Mask** | Видна | Добавляет чёрную маску Hide All или инвертирует существующую маску целиком с сохранением плотности, растушёвки и выделения. |
| **Layers** | **Smart Object** | Видна | Конвертирует выбранные слои/группы на месте либо делает сводную копию видимых слоёв. Существующий Smart Object не оборачивает повторно. |
| **Layers** | **Curves** | Видна | Добавляет нейтральные Кривые с обтравкой (clipping) прямо над выбранным слоем/группой. |
| **Layers** | **Hue / Sat** | Видна | Добавляет нейтральный Цветовой тон/Насыщенность с обтравкой над выбранным слоем/группой. |
| **Layers** | **Solid Color** | Видна | Открывает штатную палитру Photoshop и вставляет редактируемую заливку без обтравки над цепочкой clipping. |

### Экспорт и безопасность сцены

- **Сохранение PNG без повторного открытия:** экспорт и копирование идут через один временный документ; перед заменой файла проверяются сигнатура, размеры, битность, режим и CRC всех блоков PNG. При конфликте имени доступны режимы **Replace**, **Numbered** (`Name (2).png`) и **Stop** (**Actions → PNG export**).
- **Резервное восстановление и диагностика:** при замене PNG создаётся временная резервная копия; отчёт (**Copy report** / **Save .txt**) хранит последние 8 операций, 100 событий сессии и текущую очищенную конфигурацию (`defaultsCustom`, `lastTool`, `actions`) с полной очисткой путей Windows/Unix.
- **Защита документа:** команды проверяют живые ID слоёв внутри `executeAsModal`, блокируют повторный запуск и запуск при открытом окне настроек, заранее отклоняют недопустимую обтравку/маску на слое `Background` и откатывают изменения через `suspendHistory` при ошибке/отмене.

## Интерфейс, пресеты и горячие клавиши

Верхняя панель (**Quick launch**, **Arrange**, **Labels**, **Settings**) закреплена над областью прокрутки при любой высоте панели (`176×96`–`4096×4096`), длинные имена файлов в статусе сокращаются в середине (`… (2).png`) с полным текстом в деталях. Настройки открываются в отдельном изменяемом окне (`300×260`–`1200×1200`) с вкладками **View**, **Buttons**, **Actions**, **Help**.

| Клавиша / ввод | Контекст | Действие |
| --- | --- | --- |
| `/` или `Ctrl+K` (`Cmd+K`) | Фокус в панели (вне полей ввода) | Открыть **Quick Command Palette** (по физическому `KeyboardEvent.code`, работает в EN/RU/FR раскладках). |
| `Ctrl+Shift+Enter` или `Alt+Enter` | Фокус в панели (вне полей ввода) | Повторить последний сохранённый инструмент (`photoshoptool.lastTool.v1`) или открыть палитру, если истории ещё нет. |
| `Ctrl+,` (`Cmd+,`) | Фокус в панели (вне полей ввода) | Открыть окно **Settings**. |
| `expand 24` · `contract 16` · `smart 12.5` · `png 0` | В палитре команд | Проверить, показать превью (`Set … · Run`), сохранить параметр только своей группы и сразу запустить инструмент. |
| `Arrow` / `Home` / `End` / `Enter` / `Escape` | Палитра, вкладки, свотчи, модалка | Навигация по элементам/цветам или пошаговый выход (`Popover цвета → Отмена цвета → Быстрый запуск → Подсказка → Панель импорта → Перестановка → Настройки`). |

- **Элементы Spectrum UXP и профили:** `<sp-radio-group>` для плотности, углов, темы (`Auto`/`Dark`/`Light`), конфликта PNG и режима импорта кнопок; `<sp-switch>` для подписей; `<sp-checkbox>` для видимости и sRGB; `<sp-picker>` с фиксированной шириной для **пресетов вида** (`Compact · Rounded`, `Compact · Square`, `Compact · Icons Only`, `Roomy · Labels`, `Roomy · Icons Only`, `Minimal · 36 px`), **профилей Actions** (`Balanced · Replace`, `Iterative · Numbered PNG`, `Web · sRGB + Small`, `Archival · Stop + Fast 0`) и быстрых шагов **Expand / Contract**.
- **Строгий монохром `R=G=B` и контраст WCAG 2.2 AA:** все нейтральные поверхности, рамки, поля, диалоги и `<sp-popover>` / `<sp-menu>` используют чистые серые тона (`>= 4.5:1` для текста, `>= 3.0:1` для границ элементов). **Accent color** понимает `#RGB`, `#RRGGBB`, `rgb()`, `hsl()` и `Monochrome`, включает переключатель `HEX`/`RGB`/`HSL`, свотчи, расчёт контраста WCAG, откат черновика по `Escape` и автоматический контрастный `--focus-ring`, если выбранный акцент слабее `3:1`.
- **Слайдеры, статус baseline и индикаторы изменений:** каждый `<sp-slider>` связан с точным числовым полем и кнопкой **Reset**; шкала расширяется под введённые значения (`36–4096 px`, `1–500 px`, `0–100%`), дедуплицирует `Enter` + `blur` (с повторной попыткой при ошибке записи), сохраняет `0`/`false` и сбрасывает значение двойным кликом по слайдеру. Блок **Snapshots & Defaults** показывает активный эталон (`Factory defaults` или `Local custom defaults · N modified`) и подсвечивает изменённые кнопки **Reset** без сдвига верстки.
- **Фильтр кнопок и перестановка:** поиск по кнопкам в **Buttons** (с сообщением при пустом результате), кнопки **Show all** / **Defaults**, а также перестановка перетаскиванием, двумя кликами или стрелками клавиатуры.

## Снапшоты настроек: копирование, вставка и локальные defaults

Снапшоты экспортируют только разрешённые локальные параметры в JSON (`schema: 1`, единицы, `appearance`, `actions`, `visibility`, `order`) **без путей, токенов и секретов**, и никогда не читают буфер обмена сами:

| Кнопка | Где находится | Назначение |
| --- | --- | --- |
| **Copy appearance** | Settings → View → Snapshots & Defaults | Копировать только оформление (`theme`, `size`, `corners`, `labels`, `buttonSize`, `accentColor`). |
| **Copy all** | Settings → View → Snapshots & Defaults | Копировать полную конфигурацию (`appearance`, `actions`, `visibility`, `order`). |
| **Export defaults** | Settings → View → Snapshots & Defaults | Копировать текущие локальные или заводские defaults (`local-defaults` / `factory-defaults`). |
| **Paste / Import** | Settings → View → Snapshots & Defaults | Вставить JSON (`Ctrl+V`), проверить **Pre-flight diff**, выбрать **Merge** или **Replace** для видимости кнопок и нажать **Apply live** или **Save as local default**. |
| **Save as default** / **Reset appearance** / **Factory defaults** | Settings → View → Snapshots & Defaults | Закрепить текущие настройки в `photoshoptool.defaults.v1`, сбросить вид к активным defaults или очистить пользовательские defaults. |
| **Reset actions** | Settings → Actions | Сбросить параметры Expand, Contract, Smart Area и PNG-экспорта к активным defaults. |

Если запись в буфер обмена запрещена, прямо под блоком открывается текстовое поле для ручного выделения и копирования.

## Архитектура и разработка

| Путь | Назначение |
| --- | --- |
| `plugin/core/` | Реестр, одиночный раннер, диагностика, host/history хелперы, доступ к папкам, безопасная запись файлов, парсер цветов, настройки и снапшоты. |
| `plugin/tools/` | Модули `png`, `psd`, `selection` и `layers` ([руководство](docs/adding-tools.md)). |
| `plugin/ui/` | Панель с закреплённым заголовком, палитра быстрого запуска, окно настроек, слайдеры, перестановка, подсказки, фокус, расчёт высоты и UXP CSS. |
| `scripts/` | Генерация манифеста и метаданных из `package.json` (`x.y.0` → `vX.Y`), воспроизводимая сборка `.ccx` и статические проверки. |
| `tests/` | Автотесты на Node `--test` с имитацией Photoshop, UXP и DOM. |

```sh
npm test        # Все модульные и UI-тесты с моками (Node 22+)
npm run build   # Сборка plugin/manifest.json, plugin/product.json, dist/*.ccx и SHA256SUMS.txt
npm run check   # Проверка синтаксиса, манифеста, импортов UXP и отсутствия чтения буфера
```

Без внешних npm-зависимостей. Соблюдаются ограничения CSS в Adobe UXP (только Flexbox без CSS Grid, без сокращённого `font:`, без `text-transform`, без CSS-переходов/анимаций, `<sp-popover>` поверх текстовых полей).

## Проверки и границы применимости

- **Проверено локально (Node + UXP-контракты + сборка + живой Photoshop Beta 28.2):** `npm test` (210/210 тестов, включая строгую проверку read-only `value` у `<sp-picker>` / `<sp-dropdown>` / `<sp-menu>` / `<sp-radio-group>`), `npm run build`, `npm run check`, независимая проверка `.ccx` через Python `zipfile` (43 файла, SHA-256 `6cfa1db4ed4df934cae549cbe12431089eb6b26a7f21ba4b563785622cdc6696`), а также живая установка через UPIA и инициализация `relayPanel` в **Adobe Photoshop (Beta) 28.2** на Windows 11 без единой ошибки и предупреждения в `UXPLogs`.
- **Интерактивная визуальная проверка:** ручная проверка окна настроек, `<sp-popover>`, палитры быстрого запуска и боевых операций над документами в Photoshop 2027 (`28.0`) и Beta остаётся на стороне пользователя.

Исходный репозиторий: **[NasaatR/Photoshop_Tool](https://github.com/NasaatR/Photoshop_Tool)** · [Лицензия MIT](LICENSE) · Иконки [Lucide](https://github.com/lucide-icons/lucide) ([LICENSE-LUCIDE.txt](LICENSE-LUCIDE.txt)). Подпись в интерфейсе: **Made by Nasaat**.
