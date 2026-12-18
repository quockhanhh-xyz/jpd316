# Kế hoạch kiểm tra và hồi quy

## Mốc B · Bản web nhẹ

Chạy `npm run lint`, `npm test` (gồm `tests/pagesLight.test.ts` kiểm chỉ mục nhẹ v2, từ chối mảng `pages` rỗng, đối chiếu 21 tệp / 5.032 mục và ánh xạ `resolveLegacyPage`), `npm run build` và `npm run test:pages` với Chrome. Bản dựng phải đạt đúng 21 tệp dữ liệu trong `dist/course/`, tổng dữ liệu bộ 11.0 dưới 15 MiB và không có ảnh `.jpg`/`.pdf` trong `dist/`. `tests/pages.mjs` kiểm lối vào trống, 20 bài, lối tắt `Từ vựng` trên thẻ bài, Bài 20 + nguồn chi tiết, đề hỗn hợp 20 câu, trang phục hồi sạch, các đường dẫn cũ `#/reader/:source/:page` (1 bài, 2 bài và không xác định) và đảm bảo 0 yêu cầu tải ảnh sách.

## 1.3.0 · Bản web (mốc lịch sử có 461 ảnh trang)

Chạy npm run lint, npm test, npm run build và npm run test:pages với Chrome. Bản dựng cần vượt kiểm tra toàn bộ 482 tệp. Mô phỏng tệp tĩnh ở /jpd316/ để phát hiện lỗi đường dẫn. Kiểm hồ sơ mới vào Bài 1, quay lại kệ, sao chép đường dẫn chung, chọn Bài 20, trở lại đúng mục, mở ảnh rồi quay lại, luyện đề và tải lại ở câu 2. Hồ sơ di động riêng phải mở được trang phục hồi với kho trống, ba trang cuối, lịch ôn và Bài 1. Từ chối yêu cầu ngoài gốc hoặc ghi dữ liệu lên mạng. Kiểm lại địa chỉ thật bằng biến JPD_SITE trỏ đến URL có dấu gạch chéo cuối.

Các kiểm thử của bản demo bên dưới cần npm run build:demo trước khi chạy. Bộ học trên Pages chỉ do bước đóng gói đã kiểm tạo ra.

## Mốc 11 · Kiểm hai chế độ

Chạy bản chung từ cây sạch không có dữ liệu riêng. Kiểm demo, nhập, chế độ ôn, phục hồi, dung lượng và quyền truy cập. Trên bản cá nhân, thử tệp khởi động, cổng trùng, đường dẫn có dấu, hồ sơ mới và hai tab. So tất cả kho trước và sau khi duyệt, phục hồi, cập nhật, ngắt ghi và chuyển máy. Kiểm mọi trang, các ranh giới, độ rõ khi zoom, số yêu cầu trước khi đọc và khả năng trở lại câu dở. Chỉ dùng hồ sơ tạm.

## Mốc 10 · Bản dùng hằng ngày

Chạy lint, typecheck, test, build và `npm.cmd run test:batch -- --clean` trong bản sao cài từ lockfile không có dữ liệu riêng. So từng byte tệp dựng và chạy `node tools/release.mjs` tại nơi đóng gói. Kiểm mở lại cùng địa chỉ, tệp ngoài danh mục, lỗi tải mô-đun, chế độ sáng tối, màn hình hẹp và quay lại giữa đề.

Đối chiếu từng chế độ trên từng bài và từng chặng riêng cho dev và preview. Thử trọn hai đề trên bản tĩnh. Kiểm trùng mục tiêu, hai thứ tự chọn, nhiều seed, nâng cấp từ bản cũ, lịch chung và tệp lớn. Chỉ chụp bằng chứng ở đích mới khi có cờ yêu cầu. Không ghi đè bản khóa.

## 09 · Kiểm phiên hỗn hợp

Chạy npm.cmd run lint, npm.cmd run typecheck, npm.cmd test và npm.cmd run build. Chạy npm.cmd run test:batch -- --clean từ bản sao sạch đã dựng, không kèm dữ liệu cá nhân. Khi đã có hai máy chủ chạy npm.cmd run test:privacy. Dữ liệu minh họa tự viết.

Kiểm hai bộ có câu cùng ID, nháp và hai kết quả khác nhau. Thử đổi thứ tự, sao lưu, tải lại, thử lỗi rồi thay phiên bản bộ thứ hai ở tab khác. Không ghi đè từ tab cũ. Đối chiếu từng kho lịch trước và sau. Kiểm cả đề trống, chỉ một cặp, lựa chọn có mặt sau giống nhau, câu đọc chung và mục tiêu khác nghĩa. Dùng 100 hạt và kiểm cả lượt ngắn hơn số bài. Kiểm màn hình hẹp, phím Tab, cách đọc trước và sau khi mở lời giải, tải chậm và thử lại.

## 08 · Kiểm nhập và học nhiều bộ

Chạy Node 24, lint, typecheck, test và build. Với máy chủ dev đúng cổng, chạy `npm.cmd run test:batch` cho dữ liệu vườn cây tự viết. Bản sao sạch đã build dùng `npm.cmd run test:batch -- --clean`. Mô phỏng hai tab, nhập trùng, lỗi ghi, hạn mức, xung đột, tải lại, thứ tự 20 bài và toàn bộ kho.

Khi có cấu hình kiểm cục bộ, chạy riêng `npm.cmd run test:batch -- --private --probe --matrix` và `npm.cmd run test:batch -- --private --probe --journey`, lặp lại với `--preview`. Từng bài cần đủ năm chế độ đến kết quả. Đối chiếu lịch sau luyện tự do, nháp, thứ tự và từng kho sau phục hồi. Chạy riêng kiểm bốn bài lịch sử.

Mọi chỉ dẫn chụp của các mốc cũ là lịch sử. Chỉ khi chủ động lưu mới thêm `--capture local/evidence-08-ten-moi`. Không dùng lại thư mục có sẵn.

## 07 · Nghiệm thu bốn bộ

Mọi lệnh bên dưới chạy trong web, Node 24. Mỗi lệnh cần mã thoát 0 trước lệnh sau. Dùng máy chủ và build công khai không mang biến riêng. Chạy Python tools/check.py --negative rồi tools/check.py với UTF-8, lint, typecheck, test, build như phần trước. Dùng dev 5173 và preview 4173. Trong tiến trình kiểm riêng, giữ các biến 05–06 và chạy lại danh sách lệnh 06. Bổ sung sáu biến trỏ đến tệp đã chọn cho lô mới. Hai cặp đầu dùng lại danh mục gốc. Không đặt tiền tố VITE cho biến dữ liệu.

```powershell
npm.cmd run check:lessons -- JPD_CATALOG JPD_PACK_01_07 JPD_CATALOG_02 JPD_PACK_02_07 JPD_CATALOG_03 JPD_PACK_03 JPD_CATALOG_04 JPD_PACK_04
npm.cmd run test:course -- --private --probe
npm.cmd run test:course -- --private --probe --preview
npm.cmd run test:privacy
```

Kiểm riêng từng cặp bằng cách giữ lại hai tên biến tương ứng trong lệnh đầu. [Bộ thử](../tests/course.mjs) kiểm nhập lộn thứ tự, các chế độ, nháp, tiếp tục sau phục hồi, lịch độc lập, kích thước và zoom. Thiếu biến hoặc chọn sai phiên bản phải dừng. Cờ --resume-only chỉ dành chẩn đoán phần phục hồi, không thay nghiệm thu.

Mặc định chạy không ghi ảnh hoặc mẫu. Nếu cần lưu mới, thêm `--capture local/evidence-08-ten-moi` vào sau cờ của một lệnh ở bản có vùng riêng, thay tên mỗi lần. Không dùng riêng --capture như hướng dẫn lịch sử. [Chốt ghi](../tests/evidence.mjs) từ chối đích đã tồn tại, ngoài vùng hoặc dùng liên kết. Không truyền cờ chụp trong bản sạch.

Tạo thư mục mới ngoài cây tài liệu, chỉ sao chép app, tests, package.json, package-lock.json, tsconfig.json, vite.config.ts và eslint.config.js. Xóa biến trong tiến trình này. Chạy `npm.cmd ci --offline --no-audit --no-fund` nếu cache có đủ, lint, typecheck, test, build rồi lần lượt `npm.cmd run test:review -- --clean`, test:pack, test:recovery, test:lessons và test:course cùng hậu tố. Mỗi bộ tự đóng preview của mình. So SHA-256 từng tệp dist theo đường dẫn tương đối. Chạy lại kiểm tra liên kết sau tài liệu. Không đưa bản sao, học liệu, trang nguồn hoặc log thô vào bản sạch.

## Mốc 06 · Chạy trong hồ sơ Chrome tạm

Dùng Node 24, Chrome và Python có sẵn. Khởi động dev cổng 5173 và preview cổng 4173 sau build, mỗi máy chủ trong một PowerShell không có biến riêng. Chỉ đặt biến đường dẫn tuyệt đối ở tiến trình kiểm thử. Giữ bộ đối chiếu cũ với JPD_CATALOG, JPD_PACK và JPD_TOTALS. Bổ sung JPD_PACK_UPDATE cho bản cập nhật, JPD_CATALOG_02 và JPD_PACK_02 cho cặp khác. JPD_OLD_C tùy chọn trỏ bản lỗi tổng hợp thực từ bản cũ. Nếu thiếu, bài phục hồi tạo mẫu tổng hợp tại chỗ.

~~~powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run check:pack
npm.cmd run check:lessons -- JPD_CATALOG JPD_PACK_UPDATE
npm.cmd run check:lessons -- JPD_CATALOG_02 JPD_PACK_02
npm.cmd run check:lessons
npm.cmd run test:browser -- --catalog --probe --preview
npm.cmd run test:drills -- --catalog --probe --preview
npm.cmd run test:review -- --catalog --probe
npm.cmd run test:review -- --catalog --probe --preview
npm.cmd run test:pack -- --private --probe --stress
npm.cmd run test:pack -- --private --probe --preview
npm.cmd run test:recovery
npm.cmd run test:scale
npm.cmd run test:lessons -- --private --probe
npm.cmd run test:lessons -- --private --probe --preview
npm.cmd run test:privacy
python -X utf8 tools/check.py --negative
python -X utf8 tools/check.py
~~~

Với cặp khác, đặt hai biến môi trường mới trỏ manifest và gói, truyền tên biến theo thứ tự vào check:lessons. Có thể truyền nhiều cặp. Thiếu đầu vào phải lỗi. Kiểm mục, nghĩa, nguồn, địa chỉ, liên kết, biến thể chấm và thẻ bị khóa trước khi xác nhận.

Phục hồi thử Vườn nhỏ qua A, B, C, xuất lại, sửa bản cũ, hủy và các tệp hỏng, quay lại sau ghi chú, hết chỗ ghi tùy chọn. Thử nâng kho bị ngắt rồi mở lại, 161 phiên bản, 200 sửa, 1.000 sự kiện, chấm cùng giờ và hoàn tác. Kiểm danh mục tạm, tình huống đảo thứ tự, đọc tạm, lượt 5 mục, nháp, năm chế độ, giao diện hẹp và zoom. Không dùng cờ chụp đè chứng cứ cũ.

Tạo bản sạch ngoài cây học liệu chỉ bằng app, tests, package.json, lockfile và cấu hình Vite, TypeScript, ESLint. Cài npm.cmd ci, chạy bốn lệnh đầu rồi test:review, test:pack, test:recovery, test:lessons với hậu tố -- --clean. So từng đường dẫn và SHA-256 của dist. Dùng máy chủ tạm riêng và không chuyển bất kỳ dữ liệu riêng nào vào bản sạch.

## Mốc 05

Dùng Chrome với hồ sơ thử và hai cổng dev, preview. Trước tiên chạy lại toàn bộ bộ thử 04 ở dưới với kho đích v4. [Kiểm thử phục hồi](../tests/restore.test.ts) dựng phiên sai ở cả hai phiên bản cũ. [Kiểm thử định dạng](../tests/pack.test.ts) kiểm dữ liệu bất hợp lệ, xung đột và phân tách. [Luồng trình duyệt](../tests/pack.mjs) dùng gói tự soạn và tùy chọn gói do người vận hành chỉ định.

Đặt JPD_CATALOG và JPD_PACK thành đường dẫn tuyệt đối tới hai tệp trên máy, JPD_TOTALS là mảng chín số như hướng dẫn bên dưới. Dùng biến PowerShell của tiến trình. Không đặt biến Vite.

~~~powershell
npm.cmd run check:pack
npm.cmd run test:pack -- --private --probe --stress
npm.cmd run test:pack -- --private --probe --preview
npm.cmd run test:privacy
~~~

Cờ stress tạo lịch sử tổng hợp bằng thư viện thật. Cờ capture chỉ dùng tại máy để tạo ảnh mới trong vùng riêng. Khi thử bản sạch, sao chép riêng app, tests, package và lockfile, cấu hình Vite, TypeScript và ESLint, gỡ các biến riêng, cài ci, lint, typecheck, test và build. Chạy test:review -- --clean và test:pack -- --clean bằng npm.cmd run. Hai lệnh tự tạo preview tạm ở cổng 4185 và 4186. Đối chiếu danh sách, SHA-256 từng tệp build. Giữ nguyên bằng chứng cũ.

## Bộ thử mốc 04

Chạy ở thư mục web, với Node từ 24.0.0, npm và Chrome. Các lệnh bên dưới sử dụng dev 5173 và preview 4173. Bắt đầu bằng `npm.cmd ci` nếu cần cài lại. Chạy `npm.cmd start` trong cửa sổ khác nếu dev chưa mở. Sau build, mở `npm.cmd run preview` trong một cửa sổ khác. Không dùng hồ sơ học thật cho kịch bản tự động.

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

Ở máy có học liệu, dùng biến theo phần Đối chiếu tại máy bên dưới. Cấp `JPD_CATALOG` từ đường dẫn manifest, lấy `JPD_TOTALS` từ biên bản riêng. Dùng dấu thử của mốc 02. Trên máy thiếu học liệu, bỏ `--catalog --probe`, bỏ hẳn lệnh kiểm tra dấu riêng.

```powershell
npm.cmd run test:browser -- --catalog --probe --preview
npm.cmd run test:drills -- --catalog --probe --preview
npm.cmd run test:review -- --catalog --probe
npm.cmd run test:review -- --catalog --probe --preview
npm.cmd run test:privacy
```

- [Kiểm thử lịch](../tests/review.test.ts) chuyển giờ trực tiếp cho hàm. Đối chiếu DefaultScheduler gốc với 4 mức ở New, Learning, Review, Relearning. Kiểm tra cả thẻ và revlog, biên 1 ms, trễ bảy ngày, đổi ngày Việt Nam, giới hạn, khóa nghĩa, cách ly, hoàn tác và dữ liệu lỗi.
- [Hồ sơ cũ](../tests/legacy.mjs) tạo dữ liệu v2 bằng mô hình luyện tự do. [Hồi quy](../tests/drills.mjs) giữ ca v1, thêm v2 và so bốn kho lịch trước và sau năm chế độ. Mở danh mục phải giữ cả chín kho.
- [Phiên ôn trên Chrome](../tests/review.mjs) dùng giờ giả lập trong hồ sơ tạm với múi giờ trình duyệt Los Angeles, không đổi đồng hồ Windows. Thử chấm sai, hoàn tác sau tải lại, hai tab cùng chấm hoặc tranh suất, mất kết nối, hết dung lượng và hủy giao dịch. So dữ liệu phục hồi v2, v3, từ chối nhập đè rồi chấm song song cùng giờ. Thêm `--capture` để lấy ảnh demo vào `local/screens-04`. Không ghi lại ảnh mốc trước.
- Bản sạch chỉ sao chép app, tests và các tệp npm, TypeScript, ESLint, Vite như hướng dẫn mốc 02. Cài từ lockfile, chạy lại bốn lệnh đầu và `npm.cmd run test:review -- --clean`. Kịch bản mở và đóng preview 4185. Không cấp biến riêng. So SHA-256 mọi tệp dist theo đường dẫn tương đối. Sau khi cập nhật tài liệu riêng, chạy `python -X utf8 tools/check.py --negative` rồi `python -X utf8 tools/check.py` tại bản có sách.

## Bộ thử mốc 03

Giữ toàn bộ bộ thử 02. Các lệnh npm dùng chung tại thư mục web. Chạy lint, typecheck, test và build trước các ca dưới đây.

| Lệnh | Phạm vi |
|---|---|
| `npm.cmd test` | Thêm [ca luyện tập](../tests/drills.test.ts) cho dữ liệu 0–3 mục, cặp trùng, hạt giống cố định, khóa, quy tắc chữ, chống lộ, câu mơ hồ, giãn cách, điểm gốc, lỗi, thay đổi ID và nội dung |
| `npm.cmd run test:drills` | [Kịch bản Chrome](../tests/drills.mjs) trên dev dùng hồ sơ tạm. Khởi tạo kho v1 có điểm đọc tin 6, chạy nâng cấp, làm năm chế độ, kiểm tra DOM và cây trợ năng, hai thẻ nộp cùng lúc, ghi muộn, tải lại, đóng mở, lỗi lưu, màn hẹp, tối và zoom |
| `npm.cmd run test:drills -- --probe --capture` | Lệnh tạo ảnh riêng của mốc 03, không chạy lại cờ chụp khi cần giữ ảnh cũ. Thêm `--catalog` khi có biến JPD_CATALOG để so toàn bộ kho trước và sau thao tác chọn tệp, đóng và tải lại |
| `npm.cmd run test:drills -- --preview --probe` | Thử bản build trên 4173. Dùng cách cấp biến như trên nếu đối chiếu thêm danh mục |
| `npm.cmd run test:drills -- --clean` | Trong bản sao sạch sau build, tự mở và đóng preview trên 4184. Không cần biến riêng, tệp dấu hay danh mục |

Các sự kiện compositionstart, compositionend, keydown và Enter lặp được mô phỏng. Phép thử này không thay thế thao tác với bộ gõ hệ điều hành. Câu mơ hồ được dựng trong kiểm thử đơn vị, tách khỏi demo. Nếu chạy lại ảnh hồi quy 02, ghi vào `local/screens-03/regression` để bảo toàn ảnh cũ. Xem thêm [quy tắc nội dung](CONTENT_GUIDELINES.md).

## Bộ thử mốc 02

Từ thư mục có [package.json](../package.json), dùng Node 24, npm và Chrome. Xem [hướng dẫn Windows](../README.md) trước khi mở máy chủ.

| Lệnh | Điều kiện và quan sát |
|---|---|
| `npm.cmd run lint` và `npm.cmd run typecheck` | Kiểm tra ESLint với ngưỡng 0 cảnh báo và TypeScript strict |
| `npm.cmd test` | [Kiểm thử mô hình](../tests/model.test.ts) dùng demo và [dữ liệu giả](../tests/fixture.ts). Kiểm tra ruby, ID, nghĩa, thứ tự hoán đổi, vị trí, tham chiếu, tìm kiếm, lỗi phiên bản, kiểu và tệp |
| `npm.cmd run test:browser` | [Kịch bản Chrome](../tests/browser.mjs) chạy khi cổng 5173 đang mở. Hồ sơ tạm mới, đóng và mở lại cùng hồ sơ, sau đó bỏ hồ sơ thử. Kiểm tra nội dung, phím, vị trí, lịch sử, lỗi lưu và danh mục giả |
| `npm.cmd run build` rồi `npm.cmd run preview` | Tạo dist và mở ở 4173. Dùng `npm.cmd run test:browser -- --preview` trong cửa sổ khác. Kiểm tra riêng việc báo cổng bận bằng cách khởi động máy chủ lần hai |
| `npm.cmd run test:browser -- --clean` | Sao chép app, tests, package.json, package-lock.json, tsconfig.json, vite.config.ts và eslint.config.js vào nơi trống. Chạy ci, lint, typecheck, test, build trước. Bài thử tự mở và đóng preview ở 4183. Đối chiếu SHA-256 toàn bộ dist giữa hai bản |

Với mỗi giao diện sáng và tối, kiểm tra bề rộng 1440, 1280, 360 và 1152 ở tỉ lệ điểm ảnh 1,25. Đặt thêm mức thu phóng 125% trong Preferences của một hồ sơ Chrome tạm khác. Đo tràn ngang, vị trí ruby, nút quay lại và tiêu điểm qua đổi chiều rộng. Dùng `--capture` để lưu ảnh riêng chỉ có demo, trước khi chọn danh mục thật. Các liên kết nguồn ngoài không được kích hoạt trong lượt học tự động.

### Kiểm tra tách dữ liệu

Chỉ trong bản làm việc riêng, tạo tệp giả trước build. Giữ nguyên tệp nếu đã tạo từ lần thử trước.

```powershell
New-Item -ItemType Directory -Force -Path local | Out-Null
if (-not (Test-Path -LiteralPath 'local/privacy-probe-02.txt')) {
  Set-Content -Encoding utf8 -LiteralPath 'local/privacy-probe-02.txt' -Value ('demo-private-' + [guid]::NewGuid().ToString('N'))
}
npm.cmd run build
```

Mở cả dev và preview. Chạy `npm.cmd run test:privacy` để [quét mọi tệp dist](../tests/privacy.mjs), kể cả map nếu có, đối chiếu từng phản hồi preview và thử đường dẫn bị cấm. Chạy `npm.cmd run test:browser -- --probe` để đưa dấu vào danh mục giả, kiểm tra yêu cầu mạng và kho trình duyệt. Thêm `--preview` để thử cùng kịch bản trên 4173.

### Đối chiếu tại máy có học liệu

Biến `JPD_CATALOG` trỏ tới tệp cần chọn. `JPD_TOTALS` là mảng JSON các mốc trong biên bản riêng theo thứ tự số dòng, vị trí, đủ điều kiện ôn, lượt từ, mã nghĩa, ngữ pháp SGK, chữ đích, mục chỉ đọc, dấu hiệu workbook. Khi chủ động dùng `npm.cmd run test:browser -- --catalog`, Playwright mở bộ chọn tệp và đối chiếu kết quả trên giao diện. Không đọc sách trong mã kiểm thử. Kiểm tra cả Đóng và tải lại, rồi tiếp tục bài thử.

## Có thể chạy trong giai đoạn 01

Từ gốc dự án, chạy `python -X utf8 tools/check.py` với bộ riêng. Công cụ chỉ dùng Python chuẩn. Kiểm tra một lần sau khi sinh và một lần nữa sau mọi chỉnh sửa. Cờ `--write` chỉ cập nhật bảng sinh từ JSON. Cờ `--negative` thử lỗi trong bộ nhớ, không sửa dữ liệu. Đối chiếu các số tổng với [nhật ký](CHANGELOG.md) và biên bản riêng.

| Phép thử | Kỳ vọng |
|---|---|
| Tệp và vị trí | Dấu vân tay đúng nguồn, đúng nửa, số in và biên bài. Từ chối trang trống, trang ngoài vùng và lặp vị trí |
| Danh mục | Đọc được JSON, không khóa hay ID trùng, tham chiếu tồn tại, thứ tự nhóm liên tục. So nhóm chữ với chỉ mục sau khi đã đọc ảnh |
| Bảng và báo cáo | Sinh trong bộ nhớ và so toàn văn bảng, so khối số liệu trong báo cáo. Mọi đường dẫn tương đối mở được |
| Riêng tư | Tệp riêng nằm ngoài vùng phát hành. Kiểm tra quy tắc ignore, vùng mã và tài liệu chung. Khi có Git kiểm tra `git status --short`, `git ls-files` và `git check-ignore -v local/lesson-01/manifest.json` từ đúng gốc, kể cả tệp sách ở thư mục cha nếu cùng repo |

Bằng mắt, mở cả hai nửa tại ranh giới, đọc lại số trên trang, so thứ tự từng hàng chữ và mục chỉ đọc. Thử một dòng có hai dạng nối, một mục trùng và một từ trong ngữ cảnh. Tổng đúng không chứng nhận bản chép. Kết quả thực tế ghi riêng trong báo cáo nghiệm thu.

## Các trường hợp mở rộng khi có chức năng tương ứng

- Thử từ hồ sơ trống, hồ sơ có gói thiếu, người có thẻ đến hạn và người đang giữa phiên. Tải lại ở mỗi bước và quay lại bằng lịch sử trình duyệt. Chờ đúng mục, đúng trạng thái lật, không tự thêm thẻ.
- Dùng bàn phím, trình đọc màn hình và kiểm cây trợ năng trước và sau khi lật. Thử 125%, khung rộng 360 px, hai chủ đề màu và ruby của cụm đặc biệt. Không mất tiêu điểm, không tràn hoặc lộ đáp án.
- Thử từng cách luyện với đáp án đúng, sai, nhiều nghĩa, bỏ qua, Enter trong và ngay sau compositionend. Không ghi sai khi xác nhận kana. Luyện lại từ sổ lỗi không đổi trạng thái FSRS.
- Cố định đồng hồ, múi giờ và cấu hình thư viện. Thử bốn mức chấm, hai nghĩa và hai chiều, đúng hạn và quá hạn, nhấn đôi, hai tab, tải lại sau chấm và hoàn tác. So hạn và dữ liệu với thư viện đã chọn.
- Nhập sai phiên bản, trùng khóa, mất mục, đổi nghĩa, xung đột ghi chú, hết dung lượng và gián đoạn. Kho cũ vẫn nguyên. Xuất rồi phục hồi trên hồ sơ trống, so trạng thái từng thẻ và phiên.
- Kiểm kê bundle, source map, cache, thư mục tĩnh, log và yêu cầu mạng với chuỗi đánh dấu riêng. Không thấy chuỗi hoặc tài nguyên riêng lọt ra. Chỉ chạy kiểm thử build khi có ứng dụng.

## 1.2.0 · Hồi quy giao diện

Chạy lint, typecheck, test và build. Với bản dựng chung, chạy lần lượt các kịch bản test:browser, test:drills, test:review, test:pack, test:lessons, test:course, test:batch và test:recovery, thêm `-- --clean`. Dùng hồ sơ mới. Không thử phục hồi trong trình duyệt đang học.

Đo dòng nguồn, tiêu đề, nghĩa, focus và tọa độ các khung qua nhiều lần vẽ. Bao gồm danh sách lọc, cửa sổ thấp, màn hẹp, phóng to, bàn phím, Back và Forward, mở tab mới, gõ tiếng Nhật, khôi phục bản sao, mất quyền lưu và lỗi ảnh. Kiểm hộp ghi danh chỉ đóng một lớp khi nhấn Escape. Đối chiếu lịch sau chấm, hoàn tác và chấm lại. Các phép thử dùng sách chỉ chạy trong khu vực riêng của máy phát hành.
