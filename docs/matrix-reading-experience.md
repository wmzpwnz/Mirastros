# Matrix reading experience

The production /destiny-matrix view uses the existing authenticated atlas API and unchanged reference calculations. Saved results remain compatible.

The presentation provides an introduction, nine interactive plotted positions with labels, explanations for all nineteen supported positions, and a ten-step guided reading. Each reading includes position meaning, an original symbolic energy theme, a contextual opportunity, a limitation, a question, and a practice. Calculations are collapsed by default but remain inspectable and downloadable.

Texts in matrixReading.ts are original Mirastros reflection prompts. They are not quotations, certified Ladini interpretations, scientific personality assessments, diagnoses, or forecasts. The 22 editorial theme names are not presented as the original school's energy names. Do not add money, health, age or relationship calculations without a separately documented verified method.

Visual identity follows the matrix portal: silver/lavender, dark indigo, fine geometric lines, softly illuminated nodes and framed panels. Mobile uses a vertical layout and brings the selected explanation into view. Reduced motion is respected. All nodes and guide controls are keyboard-operable.

### Разбор исходных позиций

Для выбранной позиции показываем её входы из поля inputs. Кнопка с названием и числом открывает разбор исходной позиции. Линию рисуем только при наличии координат обоих узлов. Производные значения без координат остаются доступны в тексте. Подсветка и перспектива не меняют расчёт.

## Кабинет практика · /practice

Доступен любому вошедшему пользователю. Название описывает сценарий работы и не удостоверяет квалификацию. Владелец подтверждает право использовать дату. Сервер получает только дату и подтверждение, сам вычисляет 19 позиций и хранит до 100 отдельных отчётов на аккаунт. Личный атлас не перезаписывается. Удаление аккаунта удаляет отчёты по внешнему ключу.

При чтении сервер сравнивает весь сохранённый результат с новым расчётом той же версии. Расхождение или недоступная версия отключают толкования. Совпадение подтверждает воспроизводимость внутри Mirastros. Оно не подтверждает независимую проверку школы или предсказательную силу. Формулы, дата и источник фиксированы. Пояснения берутся из текущей редакции. JSON содержит расчёт, PDF создаётся локально через диалог печати браузера.

Доступ закрыт по умолчанию. После отдельного подтверждения любой обладатель ссылки видит дату и расчёт без входа. Одновременно действует одна ссылка на 1, 7 или 30 суток. Секрет находится во фрагменте адреса и отправляется в теле POST /practice/open. База хранит только хеш. Не собирать фрагменты URL, тела запросов и ответов в диагностике. Замена, отзыв, истечение срока или удаление закрывают последующие запросы. Открытая страница и скачанные копии останутся у получателей.

Перед выпуском проверить восстановление резервной копии и применить миграцию 019_practice после 018_bge. При откате приложения сохранить таблицу practice_reports. Downgrade удаляет отчёты. Повторить на стенде тесты двух аккаунтов из apps/backend/tests/test_practice.py и проверить ссылки через реальный прокси.

[Вид отчёта в Chromium при ширине 390 px, контрольная дата](previews/practice.png)

Для локальной браузерной проверки нужны одноразовая база, API на 127.0.0.1:18200, сборка web с NEXT_PUBLIC_API_URL=/api на 127.0.0.1:3196, Playwright, Chromium и poppler-utils. Указать TEST_TOKEN_FILE с токеном тестового аккаунта и при необходимости CHROMIUM_PATH. Запустить `node deployment/test-practice.cjs`. Сценарий перенаправляет /api через Playwright, создаёт и удаляет тестовый отчёт, проверяет гостевой просмотр, экспорт и отказ по отозванной ссылке. Включает проверку заголовка PDF, поскольку при отсутствии названия браузер может записать в заголовок полный URL с секретом. Печать в Safari и системные колонтитулы требуют отдельной проверки.
