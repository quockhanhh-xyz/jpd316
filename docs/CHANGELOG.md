# Nhật ký thay đổi

## Chưa phát hành · Danh mục học 20 bài

- Tách từ chính, mở rộng, mẫu bổ sung và mục đọc. Liên kết các nguồn cùng cách dùng trong từng bài. Giữ ID, ghi chú, bản sửa, sao, bộ học, lịch sử, FSRS và định dạng bản sao cũ.
- Hỗ trợ bí danh mẫu, kana và âm Hán Việt. Thư viện đếm sau gộp và trước phân trang. Truy vấn 日 cho 48 dòng từ 52 mục gốc ở 17 bài.
- Áp dụng bộ lọc trước khi chọn thẻ và câu luyện. Cho tiếp tục phiên cũ hoặc chủ động bắt đầu danh sách mới. Báo giới hạn Workbook từ Bài 13.
- Thêm kiểm kê và kiểm thử danh mục trên bản Pages cục bộ. Không thay học liệu 12.0.

## Chưa phát hành · Phạm vi học và thiết lập từng bài

- Giữ thứ tự danh sách khi học qua nhiều nhóm. Nếu thiếu thông tin sau tải lại hoặc khôi phục, giữ nhóm đã học và cho chọn **Lọc lại** hoặc **Học cả phần** trước khi học thêm.
- Chọn lại đúng chế độ hoặc phạm vi giữ số câu, chiều viết, bộ lọc và thứ tự câu. Khi đổi bài, lấy bản sao thiết lập gần nhất của bài đích trong cùng tab. Quay lại bằng trình duyệt giữ lựa chọn riêng của từng lần mở.
- Mở rộng kiểm thử trình duyệt trong `test:ux-learning`. Kiểm tra lại trường hợp phục hồi vào hồ sơ mới ở mốc D, gồm bước chủ động chọn lại phần trước khi học tiếp.

## Chưa phát hành · Học lần đầu, đổi bài và ôn thẻ

- Đặt **Đổi bài** bên cạnh hành động chính trên Trang chủ. Dùng chung danh sách tìm theo số hoặc tên Nhật ở Trang chủ, màn học và thiết lập luyện. Từ danh sách, **Học mới** mở thẳng nhóm nhỏ theo phạm vi đang xem.
- Chạm vào thẻ để lật hoặc dùng Enter và phím cách. Giữ **Trước** và **Tiếp theo** ở chân thẻ. Đặt **Hủy phiên** trong **Tùy chọn phiên** cạnh **Tạm dừng**. Giữ riêng thao tác tự chấm và ôn theo lịch.
- Lưu riêng thiết lập **Một bài** và **Nhiều bài** theo tab. Giữ điểm về, số lượng mong muốn, thứ tự đề và bộ lọc. Nút bắt đầu cho biết số câu thực. Yêu cầu chọn lại nếu phạm vi cũ hết hiệu lực.
- Bổ sung kiểm thử `test:ux-learning` cho thao tác, dữ liệu và bố cục. Giữ nguyên học liệu 12.0, âm Hán Việt, lịch FSRS và định dạng sao lưu.

## Chưa phát hành · Kiểm tra trước khi tích hợp Hán Việt

- Quay lại hoặc đóng từng lớp tra chữ trong Ôn ngay, khi luyện và ôn theo lịch. Giữ đúng mặt thẻ, vị trí và tiêu điểm. Tách nút phân tích khỏi nội dung cuộn ở màn hình ngang thấp.
- Bổ sung **Xuất bản sao tương thích** cho phiên bản trước Hán Việt. Giữ xuất đầy đủ làm mặc định. Cả hai đường xuất đều xác minh nội dung và mã kiểm tra.
- Thêm kiểm thử lịch sử trình duyệt, thẻ dài Bài 19 và phục hồi tệp. Giữ nguyên bộ 12.0, tách [hai đính chính Bài 8](DINH_CHINH_BAI_08.md) để duyệt ở lần cập nhật học liệu.

## Chưa phát hành · HV-03 · Ôn từ và xem lại đáp án

- Xem âm ở cả hai chiều lật thẻ, phần chữa bài, sổ lỗi, chi tiết kết quả và mặt đáp án khi ôn theo lịch. Tra từng chữ rồi đóng để tiếp tục đúng chỗ.
- Ẩn âm khi tự nhớ, chọn A–D, nhập câu trả lời, xem gợi ý và làm đề chưa nộp. Giữ phản hồi gọn và tự chuyển cho câu chọn đúng. Chỉ mở tra cứu sau khi nộp đề và lưu kết quả thành công.
- Đối chiếu mục gốc theo bài, phiên bản, nghĩa và câu hỏi. Bỏ phần bổ sung khi không khớp. Giữ nguyên dữ liệu học, điểm lần đầu và cách lập lịch FSRS.
- Thêm kiểm thử truy nguyên câu hỏi, kiểm tra hai mặt thẻ, đề nhiều bài, gõ và sửa bài, hoàn tác lịch ôn, thao tác bằng phím và thu phóng trình duyệt. CI chạy thêm `npm run test:han-review`.

## Chưa phát hành · HV-02 · Học mới và tra từng chữ

- Hiện âm Hán Việt dưới mặt chữ trong Học mới và chi tiết từ của 20 bài. Giữ cách đọc và nghĩa riêng. Không chừa chỗ cho từ thuần kana.
- Mở **Phân tích Hán tự** để tra từng chữ theo thứ tự. Có thể xem thẻ Kanji liên quan rồi trở về từ đang học, giữ nhóm và nháp ghi chú.
- Tìm theo âm có dấu hoặc không dấu trong bài và Thư viện. Tùy chọn **Âm Hán Việt** mặc định bật và **Hiện trong danh sách** mặc định tắt. Hai lựa chọn đồng bộ giữa các tab và đi cùng bản sao v4.
- Bổ sung kiểm thử nhóm, chuyển từ, tra cứu, 20 bài, tìm kiếm, phục hồi, bàn phím và phóng to.

## Chưa phát hành · HV-01 · Dữ liệu Hán Việt

- Bổ sung dòng âm theo từng nghĩa và dữ liệu phân tích chữ cho 1.367 từ chính và 1.747 mục chỉ tra. 968 mục không có Hán tự không nhận dòng âm. Giữ nguyên gói 12.0, thẻ, lịch ôn, bộ lọc, câu hỏi và đáp án.
- API [Hán Việt theo từ](HAN_VIET.md) kiểm phiên bản và mục đang hiển thị. Tách dấu lặp, xử lý âm theo ngữ cảnh, bỏ liên kết sai chữ hoặc sai âm. Hiển thị trên thẻ học thuộc HV-02.
- Thêm bộ kiểm 20 bài, phép dựng lại, thử khi thiếu dữ liệu và khi đổi bài. Tách mã React để dùng lại qua bộ nhớ đệm. Đưa ghi công KANJIDIC2 vào giấy phép Pages.

## Bốn phương án A–D

- Phiên mới của 20 bài chính thức có bốn lựa chọn cho mỗi câu trắc nghiệm. Có 2.798 câu thuận và 2.517 câu ngược. Dùng chung khi luyện một mục, một phần, nhiều bài, bộ học, câu sai và thi. Nhiễu bổ sung lấy từ mục đã duyệt cùng bài, nhóm kiến thức và kỹ năng.
- Khi luyện, giữ cả bốn phương án khi chữa. Trong đề thi, biểu tượng lựa chọn tạm không cho biết đúng sai. Trên màn hình nhỏ, vùng thao tác luôn có chỗ riêng.
- Giữ nguyên học liệu, khóa lỗi, lịch FSRS, IndexedDB và định dạng bản sao. Phiên cũ giữ nguyên lựa chọn. Phiên mới dùng dấu phiên bản trên câu để đối chiếu phương án và thứ tự khi tiếp tục hoặc phục hồi.
- Thêm kiểm thử ngân hàng 20 bài, chấm cả bốn đáp án, lọc, phiên cũ và trình duyệt. Tệp đo và ảnh kiểm thử chỉ lưu cục bộ.

## Luyện viết hai chiều

- Thêm Việt → Nhật, Nhật → Việt, Song song và Cách đọc → Kanji cho một bài, nhiều bài và bộ học. Phần Dạng viết khác giữ các bài điền mẫu, âm trong từ ghép và luyện tổng hợp.
- Bao phủ 1.713 mục từ vựng ở mỗi chiều trong 20 bài. Thêm gợi ý theo ký tự, xem trước romaji, chấp nhận các cách đọc đã kiểm và các biến thể nghĩa Việt. Phân biệt từ đồng âm theo ngữ cảnh.
- Phiên và lỗi cũ giữ cách chấm cũ. Khi khôi phục, hệ thống dựng lại câu viết từ đúng phiên bản học liệu. Không thêm câu vào lịch FSRS, trắc nghiệm hay số câu học có hướng dẫn.

## Bộ lọc trắc nghiệm

- Vào **Luyện tập → Trắc nghiệm → Bộ lọc** để chọn phạm vi, nguồn, phần, nhóm, một hoặc nhiều loại kiến thức và kỹ năng có câu chọn đáp án.
- Số câu cập nhật theo bộ lọc và chiều luyện. Khi hết câu phù hợp, trang gợi ý đổi điều kiện và khóa nút bắt đầu. **Xóa bộ lọc** hoặc đổi bài sẽ bỏ giới hạn, giữ lựa chọn chiều và số lượng.
- Phiên đang làm giữ nguyên danh sách câu đã chọn khi tạm dừng và mở lại. Học liệu, lịch ôn và định dạng sao lưu giữ nguyên.

## Trắc nghiệm hai chiều và phản hồi trực tiếp

- Thẻ ghi nhớ dùng nút **Lật thẻ** ở cả hai trạng thái, bỏ dòng nhãn trên nội dung và giữ phím tắt.
- Trắc nghiệm cho chọn chiều, số lượng câu và tự chuyển. Lần đầu mặc định 10 câu, chia đều hai chiều khi đủ dữ liệu. Chế độ Tất cả dùng mọi câu đủ điều kiện và tách các lượt hỏi lại cùng một từ. Cách đọc đi theo tùy chọn Furigana.
- Câu lựa chọn trong Học có hướng dẫn, Trắc nghiệm và luyện lỗi được chấm ngay. Giữ các phương án, đánh dấu đúng và sai bằng màu cùng biểu tượng. Chỉ tự chuyển sau 0,8 giây với đáp án đúng khi đã bật. Câu gõ và các đề thi giữ cách nộp cũ.
- Phiên Việt → Nhật lưu câu theo chiều đã chọn. Khi phục hồi, ứng dụng đối chiếu lại với phiên bản học liệu của phiên đó. Lịch FSRS, dữ liệu gốc và cấu trúc IndexedDB giữ nguyên. Chiều và số lượng mặc định cho phiên mới là tùy chọn riêng trên trình duyệt.

## GitHub Pages · Học gọn, ôn ngay V2 · 19/12/2026

- Khi chọn sai, lời giải hiện ngay dưới đáp án. Với lựa chọn dễ nhầm, phần giải thích nhắc rõ nghĩa vừa chọn. Khi chọn đúng vẫn chỉ hiện “Chính xác”.
- Thẻ từ vựng hiện ghi chú ngay dưới ví dụ đầu tiên khi bật Nghĩa Việt. Trong Bộ học và chế độ Thẻ ghi nhớ của Luyện tập, ghi chú chỉ xuất hiện ở mặt sau. Màn hình thấp dùng chiều ngang cho ví dụ và câu hỏi, giữ hàng chuyển mục ở cuối thẻ.
- Trang đọc giữ Trước, vị trí và Tiếp trong tầm bấm. Mục xem thêm, ghi chú và kỹ năng có vùng cuộn riêng. Tùy chọn mở hộp thoại có nhãn Nghĩa Việt và Furigana.
- Học mới dùng thứ tự nhóm cho cả chuột, chạm và phím. Có thể tra xen kẽ, quay lại nhóm hoặc tổng kết ở mục cuối. Đổi nhóm dở cần xác nhận.
- Tách phản hồi khi nhấn, rê, gắn sao, đang xem và dùng phím. Giữ nút lật, chuyển thẻ và chấm bài khi nội dung dài, kể cả ở 320 × 568. Thêm bộ kiểm trình duyệt `test:study-ui` trong CI.
- Trang chủ ưu tiên một hành động tiếp tục, tách số thẻ đến hạn, số mục và số phiên. Tìm xuyên bài ở Thư viện. Mỗi bài có Từ vựng, Ngữ pháp và Kanji, gồm cả mục tra cứu và chỉ đọc. Liên kết cũ về đúng mục khi còn hợp lệ. Đề mới loại câu hội thoại.
- Sao và bộ riêng dùng chung khóa mục. Thẻ tự lật có thể trộn và đổi chiều. Thêm lịch trực tiếp với kỹ năng hợp lệ. Giữ thẻ đã chấm, thẻ tạm dừng và tách đáp án bị ảnh hưởng bởi chỉnh sửa riêng.
- Quản lý phiên dở, chống tạo trùng, xác nhận thay thế hoặc hủy. Giữ kết quả đã chấm. Trắc nghiệm tự luyện đúng tự tiến sau 600 ms với tùy chọn tắt. Luyện viết tôn trọng IME. Rút gọn phản hồi và bỏ chú thích biên tập khỏi phần học.
- Nâng IndexedDB lên 6 và bản sao lên định dạng 4. Giữ tương thích khi nhập bản cũ, chỉ phục hồi vào hồ sơ trống. Nên xuất bản sao trước khi đổi phiên bản. Thẻ và tiến độ lưu theo trình duyệt.
- Kiểm thử V2 bằng npm run test:hoc-gon trên bản dựng Pages cục bộ. Cập nhật các ca D–H và demo theo ba nhóm học. Giữ nguyên học liệu 12.0, định danh, thuật toán FSRS và thư viện phụ thuộc.

## GitHub Pages · Bộ học liệu 12.0 · 18/12/2026

### Mở bài và khôi phục khi mạng lỗi

- Phân biệt bài đã lưu với lô tải tạm. Khi lỗi, giữ đường vào phần dùng được và phục hồi. Thử lại trong trang, giữ đích, bỏ kết quả cũ và kiểm lại giao dịch.
- Áp dụng lựa chọn jpd316:display trước ứng dụng chính bằng tệp cùng nguồn. Giữ CSP, IndexedDB v5, sao lưu, điều kiện xác nhận và lịch FSRS.
- Thêm kiểm thử RC trên Chrome và lệnh riêng Edge. CI chỉ đọc tách job demo và Pages. Scale và privacy quản lý máy chủ riêng.
- Chủ dự án đã xác nhận quyền công khai bộ 12.0 trên GitHub và Pages, bao gồm Kanji tập 2. Bản nhẹ giữ đường dẫn học hiện tại và bổ sung 374 mục ở Bài 11–20, nâng tổng số lên 5.406 mục.
- Kiểm thử lại cả bản demo và Pages trên commit sau khi merge trước khi triển khai.
- Dùng đúng đường dẫn mô-đun Vite trên Linux và Windows. Kiểm thử xuất bản sao chờ nút sẵn sàng.
- Cấu hình Zod bỏ thao tác thử chạy mã động khi tạo bộ kiểm tra dữ liệu. Bộ kiểm thử Pages theo dõi cả sự kiện vi phạm CSP ngay từ khi mở trang.

### Mốc H (Hoàn thiện trải nghiệm và nghiệm thu toàn dự án)

- **H1.1 · Sửa triệt để lỗi thanh điều hướng `.bar nav` chồng lên `.bookTrail` gây nhận nhầm click** (`app/src/experience.css`): thống nhất điểm ngắt mobile của `.shell .bar` từ `740 px` lên `760 px` khớp với `style.css` (giữ `height: auto` tự chứa đủ 2 hàng trong khoảng `741–760 px`), đồng thời tách `@media (max-height: 500px)` thành hai nhánh rõ ràng: một hàng gọn cao `46 px` cho màn ngang/zoom (`min-width: 560px`, phục vụ `568×320`, `674×336`, `683×384`, `739–768×500`, `844×390`) và lưới 2 hàng tự giãn cho màn hẹp (`max-width: 559px`, phục vụ `320×500`). Xác minh chồng lấn **`0 px`** trên đủ 28 khung nhìn biên cùng Chrome zoom thật `125%` và `200%` (click tọa độ tâm `Đổi bài` và phím `Enter` đều mở đúng `#/choose-practice`, `Back` trả về `#/practice/jp-l01`).
- **H1.2 · Đưa nút Bắt đầu gọn trên màn thấp và khử hoàn toàn cắt chân nút ở hộp thoại modal** (`app/src/experience.css`): bổ sung quy tắc nén gọn phần đầu thiết lập khi `max-height: 480px` mà không giảm cỡ chữ hay ẩn phạm vi/số câu — đưa `Bắt đầu 5 câu` của Workbook Nhóm 1 lên `y = 300..346 px` (nằm trọn trong `844×390` và `683×384` trước cuộn; Một bài `264..310 px` và Nhiều bài `263..309 px` nằm trọn trước cuộn cả tại `674×336`); chuyển `.filterSheetCard` sang bố cục `flex-direction: column` với thân cuộn độc lập (`flex: 1 1 auto; min-height: 0; overflow-y: auto`) và đầu/chân cố định (`flex: none`), khử hoàn toàn lỗi cắt nút `Đóng` ở `.srsHelpDialog` (giảm từ `3/25/31 px` xuống **`0 px`** tại `844×390`, `674×336`, `568×320`) cùng kiểm chứng đồng bộ cho `.filterSheet`, `.modePickerDialog`, `.enrollBox` (giữ nguyên chặn phím nền, Escape và trả focus).
- **H1.3 · Giữ ô nhập Luyện viết và ô tìm trong tầm nhìn khi chiều cao khung nhìn co lại** (`app/src/main.tsx`): thêm `keepFocusedInputInView()` chỉ kích hoạt khi chiều cao `visualViewport` hoặc `window` co nhỏ, điều chỉnh cuộn tức thời tối thiểu trên vùng cuộn cha khi ô đang focus bị che mà không giật trang lúc đang gõ, không cướp focus khi đọc đề, bảo toàn caret, IME (`compositionstart`/`compositionend`) và nháp qua tải lại (đã kiểm chứng chuỗi co `844 → 460 → 360 → 300 px` ở Luyện viết và Thư viện).
- **H1.4 · Khắc phục bộ chọn mơ hồ trong `tests/scale.mjs`** (`tests/scale.mjs`): thu hẹp đúng hai bộ chọn `getByText('Phục hồi vào hồ sơ trống')` thành `getByRole('button', { name: 'Phục hồi vào hồ sơ trống', exact: true })` mà không tăng timeout, không nới assertion và không đổi định dạng sao lưu; `npm.cmd run test:scale` chính thức với `course/books/01.json` đạt trọn vẹn lịch sử 161 & 361 phiên bản, rollback giao dịch và chuyển đổi v4→v5.
- **H2–H3 · Chuẩn hóa biến chuyển động cục bộ, khử lóe sáng khi tải lại nền tối và nghiệm thu toàn tuyến** (`app/src/style.css`, `app/src/experience.css`, `app/src/main.tsx`, `tests/mocH.mjs`): định nghĩa biến thời lượng dùng chung (`--dur-fast: 95ms`, `--dur-swap: 140ms`, `--dur-sheet: 180ms`, `--dur-done: 240ms`, `--ease-out`), áp dụng chuyển động cục bộ chỉ dùng `opacity` và `transform ≤ 6 px` (tắt tức thì về `0ms` khi `prefers-reduced-motion: reduce`, kể cả đổi trực tiếp giữa phiên); áp dụng đồng bộ lớp `html.dark` / `html.light` ngay khi nạp mô-đun chính để không lóe nền sáng lúc tải lại chế độ tối mà vẫn giữ CSP `script-src 'self'` không cần inline script; bổ sung kiểm thử hồi quy tổng hợp `tests/mocH.mjs` kiểm H1.1–H1.3, 5 dấu vết chuyển động (`0/80/200/350 ms`), spam 10 mục liên tiếp, đường dẫn cũ `#/reader/*`, tương phản WCAG 2.2 AA hai chủ đề (`≥ 5,90:1`), hiệu năng lạnh/ấm (3+3 lượt) và tổng byte nén JS/CSS (`286.505 B` JS + `60.752 B` CSS).

### Mốc G (Bắt đầu luyện nhanh và chấm thẻ trong tầm tay)

- **G1–G2 · Thiết lập một bài & nhiều bài gọn ngay đầu màn hình, đếm chuẩn và bảo vệ bộ lọc Đề nhanh** (`app/src/practiceDisplay.ts`, `app/src/drillSetup.tsx`, `app/src/mixView.tsx`, `app/src/drillLinks.tsx`, `app/src/main.tsx`, `app/src/mix.css`, `app/src/experience.css`): đặt khối khởi chạy gọn cùng nút bắt đầu dùng số lượng thật (`Bắt đầu 5 câu`, `Học 3 thẻ`, `Ghép 3 cặp`, `≥ 46 px`) lên đầu màn thiết lập — đưa nút bắt đầu lên trong tầm nhìn trước cuộn ở cả 4 kích thước `1366×768`, `390×844`, `360×800`, `320×568` cho Bài 1 (`y = 336..382 px` thay vì `905..1275 px`), Nhiều bài (`y = 307..399 px` thay vì `858..1158 px`) và phạm vi lọc Workbook Nhóm 1 (`y = 379..465 px` thay vì `837..1216 px`); thay lưới 3+2 ô chế độ trên mobile bằng hàng chế độ đang chọn kèm hộp thoại `<dialog className="modePickerDialog">` đủ 5 chế độ (Escape trả focus); ưu tiên thẻ `.resumeRunCard` tách biệt phiên tạm dừng khỏi cấu hình mới (hiển thị rõ `Phạm vi riêng · 3 mục` so với `Cả bài`); tách đếm `129 mục · 4 hoạt động · 248 câu khả dụng` thay vì gộp `133 mục kiến thức`; chuẩn hóa đơn vị `câu`/`thẻ`/`cặp` trên `/mix` (không gọi cạnh ứng viên là cặp ghép được); bổ sung xác nhận trước khi `Đề nhanh · 20 câu` / `Đề dài · 50 câu` xóa bộ lọc/chọn bài đang dùng kèm nút `Quay lại cấu hình trước`; nâng nút `Luyện N mục` ở `320×568` màn học lên `44 px` (giữ `listTop = 269 ≤ 285` và 5 dòng trọn).
- **G3 · Năm chế độ luyện, kết quả và sổ lỗi gọn, ổn định và tôn trọng IME** (`app/src/drillPlayer.tsx`, `app/src/drillReview.tsx`, `app/src/experience.css`): gộp nhãn người nói liên tiếp giống nhau trong đoạn đọc hiểu `.dialogueExtract` (Bài 1 giảm từ 4 cột lặp xuống 1 tiêu đề và chiều cao từ `568 px` xuống `220 px` ở `390×844`, giữ nguyên thứ tự và nội dung Nhật); cố định vùng nút `.flashDock` để cả hai nút `Chưa nhớ` và `Đã nhớ` cùng nằm trọn trong khung `320×568` (`y = 411..457 px`, `46 px`, trước G `Đã nhớ` trôi xuống `y = 569 px`); rõ nhãn ô nhập kana/Kanji/mẫu câu trong Luyện viết và giữ IME/nháp; thêm chỉ báo ký hiệu + tên truy cập trạng thái ghép cặp và `line-break: strict` cho chữ Nhật (tránh rơi dấu `ー` trong `ウェルカムパーティー` đứng riêng đầu dòng ở 320–390 px); bổ sung thanh mở gọn danh sách câu `.examMapBar` trên mobile trong Kiểm tra tổng hợp; thêm lối xem lại câu bỏ trống trên màn Kết quả và đồng bộ nhãn `Loại kiến thức` trong Sổ lỗi; bảo toàn tuyệt đối 0 ghi đè lên `cardStates`/`reviewEvents`.
- **G4 · Ôn hôm nay, Quản lý thẻ, Cài đặt ôn và Hộp thêm thẻ** (`app/src/review.tsx`, `app/src/enroll.tsx`, `app/src/ui.tsx`): thu gọn trạng thái chưa có thẻ ở `#/review` (ẩn hàng chờ toàn 0 và biểu đồ 7 ngày rỗng, dùng nút mở bài động theo bài thực sự có sẵn thay vì ghi cứng `Mở Bài 1`) và ở `#/review/cards` (tách trạng thái `Chưa có thẻ nào trong lịch ôn` không hiện 6 ô lọc khỏi trạng thái `Không có thẻ phù hợp` kèm `Xóa bộ lọc`); đưa ô tìm kiếm lên đầu trong Quản lý thẻ và trả focus vào ô khi bấm `Xóa tìm kiếm`; hiển thị xác nhận `Đã lưu cài đặt ôn tập.` (`role="status"`) chỉ sau khi ghi thành công; gom lời giải nguồn nguyên văn `t.why` vào `<details className="sourceWhy">Giải thích nguồn</details>` khi tắt Nghĩa Việt hoặc Furigana mà không dùng regex cắt văn bản nguồn (giữ trọn D1/F4 cho `米国`, `国際`, `交流`, `貯金`).
- **G5 · Phiên ôn FSRS ba tầng với 4 nút chấm ổn định ngoài khung cuộn** (`app/src/reviewPlayer.tsx`, `app/src/experience.css`): cấu trúc lại `.srsRun` thành 3 tầng cố định (thanh đầu gọn + `.srsCardBody` cuộn độc lập + `.srsActionDock` cố định tách khỏi cuộn lời giải, ẩn hàng tab điều hướng ở màn hẹp/ngang thấp trong khi vẫn giữ nút Đổi giao diện sáng/tối) để cả **4/4 nút chấm** `Quên · Khó · Nhớ · Dễ` (`≥ 44×44 px`, 4 cột desktop / 2×2 mobile / 4 cột ngang `844×390`, 2 dòng gồm tên Việt và khoảng ôn thật từ `predict`) luôn nằm trọn trong khung nhìn và đạt hit-test 5 điểm ở `320×568`, `360×800`, `390×844`, `1366×768`, `844×390` cả ngay sau lật lẫn khi mở `Ví dụ và giải thích` với độ xê dịch **`0 px`** (`≤ 2 CSS px`); chuyển `Cách chấm` thành hộp thoại modal `<dialog className="srsHelpDialog">` cuộn riêng (chặn phím `1–4` phía sau, Escape đóng trợ giúp trước và trả focus về nút `Cách chấm`, không còn bóp vùng thẻ xuống 34 px ở `320×568`); đưa focus một lần vào tiêu đề `.srsResult h1` (`Đã ôn N thẻ · M lượt`, hoặc `Chưa chấm thẻ nào` khi kết thúc sớm 0 thẻ) ngay khi hoàn thành phiên mà không cướp focus khi tải lại.
- **Kiểm thử hồi quy Mốc G** (`tests/mocG.test.ts`, `tests/mocG.mjs` và cập nhật selector nút bắt đầu theo số lượng thật tại `tests/drills.mjs`, `tests/pack.mjs`, `tests/recovery.mjs`, `tests/pages.mjs`, `tests/batch.mjs`, `tests/course.mjs`, `tests/lessons.mjs`, `tests/mocD.mjs`, `tests/mocE.mjs`): bổ sung 4 kiểm thử đơn vị (tổng 73/73 unit tests) và kiểm thử E2E Chrome trên bản Pages 12.0 phủ bảng nghiệm thu G6, hit-test 5 điểm trước cuộn, đối chiếu `predict` với `ts-fsrs`, hoàn tác/chấm lại/tải lại, `Cách chấm` modal, focus hoàn thành, tắt công tắc, 5 chế độ không chạm SRS, sáng/tối, giảm chuyển động và 200% zoom.

### Mốc F (Học và tra cứu mà vẫn giữ đúng dòng)

- **F1 · Thống nhất đơn vị tiến độ `mục` và trạng thái mở bài ở Thư viện** (`app/src/studyDisplay.ts`, `app/src/collectionView.tsx`, `app/src/shelf.tsx`, `tests/recovery.mjs`): đổi nhãn tỷ lệ tiến độ từ `0/129 câu` sang `0/129 mục` (nhất quán với `eligible` tính theo `itemId` duy nhất và trạng thái `Chỉ tra cứu` khi mẫu số bằng 0) trên Trang chủ, Thư viện và chi tiết; dùng cùng điều kiện `started` như Trang chủ để hồ sơ mới ở Thư viện hiện một lối `Mở bài` rõ ràng (0 nhãn `Tiếp tục học` và không lặp `Mở đầu bài` cùng đích), chỉ hiện `Học tiếp` theo `resumePlace` khi đã có lịch sử thật và không ghi tiến độ khi chỉ mở kệ.
- **F2 · Rút gọn khung màn học và tách bảng lọc nháp trên màn nhỏ** (`app/src/packView.tsx`, `app/src/studyDisplay.ts`, `app/src/experience.css`, `tests/mocD.mjs`): thu gọn đầu màn học trên màn hẹp/ngang thấp (`≤ 660 px` hoặc cao `≤ 560 px`) kèm lối `Trang chủ` (`←`), `Đổi bài`, `Học mới`, `Tiến độ`, nút `Hiển thị` cho `Furigana` / `Nghĩa Việt`, bỏ `max-height: 55%; overflow: auto` của `.filterBar` để danh sách là vùng cuộn dọc duy nhất; tách `Phần`, `Nhóm`, `Trạng thái` vào hộp thoại `<dialog className="filterSheet">` có bản nháp độc lập, xem trước số kết quả, `Áp dụng`, `Đặt lại` (chỉ đổi nháp) và `Hủy`/Escape trả focus về nút `Lọc` trên vùng xếp chồng (`--stacked: 1`), giữ lọc trực tiếp trên desktop; sửa câu hướng dẫn sớm ở cột chi tiết rỗng. Đưa mép trên danh sách Từ vựng Bài 1 về `y = 236 px` (9 dòng trọn ở 390×844) và `y = 265 px` (5 dòng trọn ở 320×568, nút `Luyện N mục` bấm được ngay, không còn cuộn trong khung lọc ở Workbook Nhóm 1 hay 844×390).
- **F3 · Giữ focus khi tìm liên tục và khôi phục đúng dòng sau đổi kích thước** (`app/src/studyFrame.ts`, `app/src/packView.tsx`): tách cập nhật bộ lọc/từ khóa khỏi điều hướng mục trong `useStudyFrame` để gõ từng phím (`tham`, `dinh`, IME) khi đang mở chi tiết ở 1366×768 không còn mất ký tự hay cướp focus về `.detailScroll`, hiển thị rõ trạng thái mục rời bộ lọc và khóa chuyển Trước/Tiếp ngoài tập; giữ sai số vị trí `0 px` (`≤ 2 CSS px`) qua Đóng/Escape/Back ở 320, 390, 1366 khi cùng kích thước; tự động đưa hàng vừa xem (ca dòng 53 `続く`, 390×844 → 320×568 → Escape) vào vùng đọc khả dụng kèm focus nhìn thấy được, tránh ghi đè neo cuộn khi modal đang mở và chặn vòng lặp `ResizeObserver`.
- **F4 · Hiển thị chính xác cách đọc Kanji, cụm khớp trong bài và 4 tab kiến thức** (`app/src/studyDisplay.ts`, `app/src/packView.tsx`, `app/src/experience.css`): loại bỏ nhánh `u.kana || u.compounds[0]?.read` gây hiện cách đọc cả từ ghép (`ちょきん`) đứng riêng dưới chữ Kanji đơn (`貯`, ảnh hưởng 970 chữ / 879 chữ khác mặt chữ trên 20 bài) trên cả lưới lẫn danh sách, thay bằng âm On/Kun hoặc cặp `từ ghép（cách đọc）` có ngữ cảnh; tái sử dụng `matchUnitWithReason` cho tra cứu trong bài (`米国`, `べいこく`, `nước Mỹ`, `nuoc my` ở Bài 11 Kanji hiện cụm khớp và đánh dấu cụm đang tìm khi mở chi tiết `米` mà không sửa nghĩa chữ); chuẩn hóa cấu trúc chi tiết cho Kanji (`肩`, không nhãn rỗng), mục chỉ đọc (`惣菜`, `叶える` giữ cách đọc và không có quyền luyện/ghi danh), Từ vựng (`シェフ` không lặp katakana, ưu tiên cụm dùng và ví dụ đầu), Ngữ pháp (`～において／～における` đưa Cách nối và Ví dụ lên trước giải thích, gắn ký hiệu `✗ Tránh dùng` / `✓ Nên dùng`) và Tình huống, đồng bộ công tắc Furigana / Nghĩa Việt.
- **F5 · Chống chồng bảng `Học mới`, `Tiến độ` và `Hiển thị`** (`app/src/packView.tsx`, `app/src/journey.tsx`): hợp nhất trạng thái mở của các bảng công cụ trên `.lessonHead` để tại mỗi thời điểm chỉ một bảng mở, giữ lựa chọn nháp của `Học mới` khi đổi bảng, đóng lớp trên cùng bằng Escape kèm trả focus đúng nút gọi và bấm ngoài để đóng; bảo toàn trọn vẹn luồng D2 và các hành động đánh dấu, ghi chú, xác nhận, ghi danh.
- **Kiểm thử hồi quy Mốc F** (`tests/mocF.test.ts`, `tests/mocF.mjs`): bổ sung kiểm thử đơn vị phủ F1, F2, toàn bộ 970 chữ Kanji và 95 mục chỉ đọc trên 20 bài bộ 12.0, lý do khớp trong bài; cùng bộ Playwright trên bản Pages `/jpd316/` kiểm bảng nghiệm thu F6, hit-test 5 điểm `elementFromPoint` không kẹp tọa độ trước cuộn, focus sau Tab, 320/390/844/1024/1366, sáng/tối, giảm chuyển động, zoom 125%/200%, IME và chuỗi kiểm thử nền D–E.

### Mốc E (Vào web là biết học gì tiếp)

- **E1 · Hệ thống biến CSS và trạng thái điều khiển dùng chung** (`app/src/style.css`, `app/src/experience.css`, `app/src/personal.css`): chuẩn hóa biến màu ngữ nghĩa cho hai chủ đề sáng (nền giấy ấm `#faf9f5`, xanh ngọc đậm `#146352`) và tối (`#111b1b`, `#6fd8b9`) với tương phản chữ ≥ 4,5:1, thang khoảng cách 4/8/12/16/24/32 px, bo góc 8/12/16 px, vùng chạm tác vụ chính ≥ 44×44 px, trạng thái mặc định/rê chuột/nhấn/chọn/focus-visible/vô hiệu/lỗi và tôn trọng `prefers-reduced-motion`.
- **E2 · Logic tiếp tục dùng chung và điều hướng 4 đích rõ ràng** (`app/src/resumeTarget.ts`, `app/src/resumeAction.tsx`, `app/src/navState.ts`, `app/src/drillContext.tsx`, `app/src/main.tsx`, `app/src/drillSetup.tsx`): tách quy tắc tính đích tiếp tục dùng chung giữa Trang chủ, Cài đặt và Dữ liệu trên máy theo thứ tự phiên ôn dở → phiên luyện dở mới hơn vị trí đọc → vị trí đọc hợp lệ gần nhất → bài đầu hợp lệ, tách riêng lối học thử chỉ cho chế độ mẫu; sửa lỗi Cài đặt trỏ sang "Vào học thử" khi đang có phiên ôn/luyện thật; phân biệt `aria-current="page"` (đúng trang) với `aria-current="true"` (nhóm đang chọn ở `/mix`, `/errors/:deck`, `/again`, `/review/cards`, `/practice/run/:id`…), giữ phạm vi luyện theo bài, bỏ lặp tên bài ở màn Luyện tập và tinh gọn thanh điều hướng một hàng ở 844×390.
- **E3 · Trang chủ gọn và mục lục 20 bài theo dòng kèm thanh nhảy 5 bài** (`app/src/collectionView.tsx`, `app/src/personal.css`, `app/src/experience.css`): rút gọn phần đầu trả lời ngay vị trí đang học và hành động chính tiếp theo, tách rõ số thẻ đến hạn ôn (`.dayQueue`), hiển thị tác vụ dở phụ khi đồng thời có phiên ôn và phiên luyện; chuyển 20 bài sang danh sách dòng gọn có thanh nhảy nhanh `01–05`, `06–10`, `11–15`, `16–20` (mở Bài 20 trong tối đa 2 kích hoạt, chiều cao Trang chủ 390×844 giảm từ 7.123 px xuống 2.828 px, nhìn thấy ngay 3 bài trọn vẹn và 1 bài trọn vẹn ở 320×568) cùng mục mở rộng chi tiết theo bài (`Từ vựng`, `Ngữ pháp`, `Kanji`, `Luyện tập`, `Thẻ ôn`, `Mở đầu bài`, nguồn).
- **E4 · Thư viện ưu tiên tra cứu, lý do khớp, quay lại đúng focus và nhãn nguồn** (`app/src/librarySearch.ts`, `app/src/shelf.tsx`, `app/src/navigation.tsx`): đưa tiêu đề, ô tìm (mép trên `y = 153 px` ở 390×844), chọn bài và lọc `Loại kiến thức` lên đầu trang, bỏ khối chào mừng lặp cuối trang; dùng khóa chuẩn hóa một lần chặn truy vấn chỉ gồm khoảng trắng (`""`, `"   "`, `U+3000` không dựng 5.406 link); hiển thị lý do khớp chính xác cho từ ghép (`米国`, `べいこく`, `nước Mỹ`, `nuoc my` → `米国（べいこく）· nước Mỹ` kèm `Từ ghép của 米 · Bài 11`, tôn trọng công tắc Furigana/Nghĩa Việt và bảo vệ IME); phân trang kết quả theo đợt 20 mục (`日` 52 mục trong 17 bài, giữ trùng ID khác deck); khôi phục đúng khóa mục (`data-nav-key`), bộ lọc, đợt đã mở, vị trí cuộn (lệch 0 px) và focus khi `Enter → Escape` hoặc `click → Back`/`Forward`; sửa 20 nhãn sai "Học liệu riêng" bằng phân loại nguồn chính xác (`Bộ có sẵn`, `Bộ có sẵn · Đã sửa`, `Gói cá nhân`…), giảm chiều cao Thư viện 390×844 từ 10.036 px xuống 3.183 px.
- **E5 · Cài đặt theo nhóm tác vụ, sao lưu rõ ràng và thông báo nhất quán** (`app/src/main.tsx`, `app/src/ui.tsx`, `app/src/data.tsx`, `app/src/backupView.tsx`, `app/src/reader.tsx`): nhóm Cài đặt thành Hiển thị, Học và ôn, Dữ liệu trên máy; đồng bộ tùy chọn giữa nhiều tab và chỉ báo "Đã lưu" (`role="status"`) khi ghi thành công, dùng `role="alert"` khi trình duyệt chặn lưu; tách rõ `role="status"` và `role="alert"` trong Sao lưu và phục hồi kèm tóm tắt vị trí lưu, phạm vi bản sao, điều kiện hồ sơ trống và tương thích `journey.section`; thống nhất thông báo lỗi đường dẫn không tồn tại và liên kết nguồn cũ.
- **Kiểm thử hồi quy Mốc E** (`tests/mocE.test.ts`, `tests/mocE.mjs`, `tests/pages.mjs`): bổ sung kiểm thử hàm cho `resumeTarget.ts`, `navState.ts`, `librarySearch.ts` và kiểm thử Chrome trên bản Pages 12.0 phủ bảng nghiệm thu E6, hit-test `elementFromPoint` 5 điểm không kẹp tọa độ trước cuộn, focus sau Tab, zoom 125%/200%, 320/390/844/1366, sáng/tối, giảm chuyển động, IME và sao lưu/lỗi lưu.

### Mốc D (Sửa lỗi ảnh hưởng việc học và cập nhật)

- **D1 · Hiện đúng nghĩa từ ghép trên thẻ Kanji** (`app/src/kanjiCard.ts`, `app/src/pack.ts`, `app/src/review.tsx`, `app/src/drillReview.tsx`, `app/src/drillPlayer.tsx`): bổ sung hàm trình bày dùng chung tách nghĩa mục Kanji khỏi nghĩa cụm đang hỏi cho kỹ năng `reading` và `part`, đối khớp duy nhất theo định danh câu, mặt chữ hiển thị và cách đọc (không lấy cụm đầu tiên khi không khớp hoặc trùng mặt chữ mơ hồ; ghi rõ `Nghĩa của chữ <Hán tự>` khi thiếu cụm khớp duy nhất), phân biệt đáp án âm một chữ với cách đọc cả cụm, tôn trọng chỉnh sửa cá nhân, công tắc Nghĩa Việt / Furigana và giữ nguyên `id`, `semantic`, `consent`, đáp án, lịch ôn, quy tắc khóa và mặt trước không lộ đáp án.
- **D2 · Giữ Phần và đúng điểm nguồn khi Học mới** (`app/src/books.ts`, `app/src/progress.ts`, `app/src/journey.tsx`, `app/src/sourceFilters.ts`, `app/src/review.tsx`): bổ sung trường `section` tùy chọn vào `pathSchema` (giữ IndexedDB v5, tương thích bản sao cũ không suy diễn Phần), dùng `primaryRef` / `matchingRefs` tìm chính xác `place.anchor` qua các nhóm liên tiếp và sau tải lại/phục hồi, giữ hoạt động mở đầu trước khi vào mục, thông báo và cho chọn lại khi nguồn/phần mất sau cập nhật thay vì mở rộng âm thầm; đổi nhãn lọc loại kiến thức trong Quản lý thẻ từ "Nhóm" thành "Loại kiến thức".
- **D3 · Làm rõ phạm vi luyện danh sách lọc và theo hoạt động** (`app/src/packView.tsx`, `app/src/drillSetup.tsx`): hiển thị rõ số mục, số mục luyện được, số câu, số chỉ tra và đang khóa trên tab danh mục và thanh phạm vi luyện; dùng hành động rõ ràng đi qua `PracticeHandoff` ("Luyện N mục" / "Luyện danh sách lọc") trên tab danh mục, bỏ nút "Luyện phần vừa học" gây nhầm sang hoạt động khác, ghi rõ tên hoạt động ("Luyện hoạt động · <tên>") ở tab Tình huống và panel Tiến độ; giữ nguyên từ khóa trong bộ nhớ tab, khôi phục bộ lọc/vị trí cuộn khi quay lại và khóa Bắt đầu khi tải lại làm mất handoff.
- **D4 · Phân biệt trạng thái thành công, thông tin và lỗi nhập lô** (`app/src/batchState.ts`, `app/src/batchImport.tsx`, `app/src/packView.tsx`, `app/src/books.css`): tách rõ 8 trạng thái (`idle`, `busy`, `preview`, `upToDate`, `skippedNewer`, `saved`, `inputError`, `commitError`), dùng `role="status"` cho thông tin bình thường và `role="alert"` cho lỗi đầu vào/giao dịch, không gắn tiêu đề lỗi cho kết quả bình thường (kể cả khi thử lại sau lỗi lúc ghi), giữ focus hợp lý sau hủy/lỗi/hoàn tất; ưu tiên danh sách thay đổi và thu gọn nhập tệp thủ công khi đi từ "Cập nhật từ bộ có sẵn".
- **Kiểm thử hồi quy** (`tests/mocD.test.ts`, `tests/mocD.mjs`, `tests/batch.mjs`, `tests/review.mjs`, `tests/lessons.mjs`): bổ sung kiểm thử phủ 1.641 thẻ Kanji trên 20 bài, kiểm thử HTML sau render React SSR cho 5 trường hợp biên D1, kiểm thử `section` / sao lưu / phục hồi D2, phạm vi luyện D3 và máy trạng thái nhập lô D4 cùng kiểm thử Chrome thực cuối-đến-cuối.

### Mốc C (Bổ sung Kanji Tập 2 cho Bài 11–20 & nâng cấp an toàn)

- Trích xuất, đối chiếu mục lục gốc và tích hợp trọn bộ **Kanji Tập 2** (`「できる日本語」準拠 漢字たまご 中級2`, `source: "k2"`, 103 trang PDF, SHA-256 `16122973b16446cde616290bdbce62145e506b2d77bde6a4f238cf5dcf2d5d51`) cho đủ 10 bài (Bài 11–20, 40 nhóm, **352 chữ đích** từ № 357 đến № 708, **53 mục chỉ đọc `読める`**, **957 mục tiêu luyện mới**), không đưa PDF hay ảnh trang sách vào Git hay `dist/`.
- Bảo toàn đủ **293 chữ Kanji SGK cũ** ở Bài 11–20: gộp cùng bài **31 chữ** (giữ nguyên ID, `sense`, nguồn `s` và mục tiêu cũ, bổ sung `ref` của `k2`), thêm mới **321 chữ Kanji `k2`** và **53 mục chỉ đọc `read`** (`targets: []`), tách bạch hoàn toàn Tập 1 (`k`) và Tập 2 (`k2`) trong chi tiết nguồn trong khi gom chung nhãn lọc `Sách Kanji`.
- Bổ sung công cụ sinh dữ liệu tái lập và bất biến theo băm (`tools/kanji2.mjs`), nâng bộ dữ liệu nhẹ `course/index.json` lên phiên bản **12.0** (21 tệp xác minh, **5.406 mục**, **13,21 MiB**, tăng 0,80 MiB so với bản 11.0 nhẹ) và khóa kiểm chứng trong `tools/pages.mjs`.
- Nâng cấp an toàn cho người học cũ (`app/src/books.ts`, `app/src/collectionView.tsx`, `app/src/batchImport.tsx`): tự động di chuyển `confirmed` khi gói mới chỉ bổ sung nguồn `k2` mà không đổi nghĩa/đáp án/đề, giữ nguyên sao/ghi chú/lịch FSRS, vẫn khóa yêu cầu xác nhận lại khi nghĩa/đáp án thay đổi; thêm lối cập nhật trực tiếp **"Cập nhật từ bộ có sẵn"** kèm nút **"Để sau"** và tự bỏ qua gói cá nhân có phiên bản cao hơn.
- Bổ sung kiểm thử đơn vị `tests/upgradeC3.test.ts` và cập nhật `tests/pagesLight.test.ts`, `tests/sourceFilters.test.ts`.

### Mốc B (Bản web nhẹ, chỉ giữ kiến thức và chức năng học – ôn)

- Tách chỉ mục nhẹ `course/index.json` (`mode: "knowledge"`, `schema: 2`, ~11 KiB) cho bộ 11.0, bỏ danh sách 461 ảnh trang sách khỏi phát hành online và kiểm soát `tools/pages.mjs` đúng 21 tệp dữ liệu (~12,42 MiB, kiểm SHA-256, byte, `digest(pack)`, tổng 5.032 mục, chặn mọi `.jpg`/`.pdf`/`dist/course/pages/` trong `dist/`). Giữ nguyên 100% nội dung, ID và băm của 20 gói `course/books/01.json`–`20.json`.
- Tách `Prepare` ra mô-đun riêng `app/src/prepare.tsx`; siết `vite.config.ts` không cho phục vụ `/course/pages/*.jpg`; bỏ theo dõi 461 ảnh `course/pages/*.jpg` khỏi Git (`git rm --cached`) và thêm `/course/pages/` vào `.gitignore` trong khi giữ nguyên bản gốc cục bộ.
- Cập nhật trải nghiệm thay thế trình đọc ảnh: kệ tập trung vào bài học, thêm lối tắt `Từ vựng · Ngữ pháp · Kanji` ngay trên thẻ bài, bỏ khối "Đọc sách" / nút "Đọc từ đầu" ở bản nhẹ, thay liên kết ảnh bằng chỉ dẫn nguồn dạng chữ có số trang in đối chiếu.
- Biến đường dẫn cũ `#/reader/:source/:page` thành bộ định tuyến nguồn có ích: dẫn thẳng tới bài liên quan (kèm mục kiến thức trên trang), cho chọn khi trang nằm giữa hai bài (ví dụ `s/27`, `s/9`, `k/59`), hoặc trả về thư viện/vị trí trước khi trang không xác định — không gọi ảnh JPEG, không 404 và không điều hướng nhầm Bài 1.
- Bổ sung kiểm thử `tests/pagesLight.test.ts` và cập nhật `tests/pages.mjs`, `AGENTS.md`, `README.md`, `docs/ARCHITECTURE.md`, `docs/TEST_PLAN.md`.

### Mốc A (Đồng bộ nguồn & rút gọn màn ôn)

- Thống nhất mô hình lọc nguồn/phần/nhóm dùng chung (`app/src/sourceFilters.ts`) trên màn học bài, học nhóm mới, luyện một bài, luyện nhiều bài và quản lý thẻ: tách rõ `Nguồn` (SGK / Workbook / Sách Kanji), `Phần` (hợp nhất nhãn đồng nghĩa, đặt đường tra liên nguồn thành "Liên kết trong bài"), và `Nhóm` (hỗ trợ nhóm 0 = Mở đầu); khớp cùng một `ref` cho mọi điều kiện và giữ lựa chọn con còn hợp lệ khi đổi nguồn.
- Bổ sung nút **Luyện phần này** ngay cạnh số mục trong danh sách học: truyền đúng phạm vi đã lọc sang màn luyện qua bộ nhớ tab (`handoff`), ánh xạ sang ID câu đã duyệt trong ngân hàng cùng phiên bản, gợi ý chế độ thay thế khi thiếu câu cho Ghép cặp/Luyện viết, cảnh báo an toàn nếu mất ngữ cảnh sau tải lại và giữ nguyên danh sách/bộ lọc/vị trí khi quay về.
- Thu gọn màn ôn thẻ FSRS (`reviewPlayer.tsx`, `review.tsx`, `review.css`, `experience.css`): bố cục một cột gọn trong tầm mắt, đáp án không lặp từ/nghĩa, 4 nút chấm hai dòng (`Quên / Khó / Nhớ / Dễ` + khoảng ôn dự kiến thật) trên một hàng ở desktop và 2 × 2 ở màn hẹp, đưa ví dụ/giải thích vào "Ví dụ và giải thích" và giờ Việt Nam đầy đủ/phím tắt vào "Cách chấm"; dọn các đoạn nhắc lặp trên giao diện.
- Bổ sung bộ kiểm thử đơn vị `tests/sourceFilters.test.ts` phủ toàn bộ 20 bài bộ 11.0, các ca nghiệm thu A5 và lọc nguồn trong Luyện nhiều bài.

## 1.3.3 · 17/12/2026

- Chế độ Thẻ ghi nhớ hiển thị cách đọc (kana) của từ vựng có chữ Hán: mặt trước chiều Chữ → Nghĩa hiện ruby theo công tắc Furigana; mặt sau luôn hiện dòng cách đọc ngay trên nghĩa (và cạnh từ tiếng Nhật ở chiều ngược).
- Bổ sung phím tắt cho chế độ Thẻ ghi nhớ (Space/Enter lật thẻ, ←/→ chuyển thẻ, 1 Chưa nhớ, 2 Đã nhớ, S đánh dấu sao) sau toàn bộ bộ lọc IME hiện có và kèm dòng gợi ý ẩn trên màn hình hẹp.
- Bổ sung kiểm thử trình duyệt cho phím tắt Thẻ ghi nhớ và hiển thị cách đọc khi bật/tắt Furigana.

## 1.3.2 · 17/12/2026

- Thống nhất lối vào Luyện tập trên thanh menu với công tắc chuyển nhanh "Một bài | Nhiều bài" ở đầu trang chọn bài luyện, thiết lập luyện một bài và trang Luyện nhiều bài; bỏ các liên kết lặp trên trang chủ và DrillLinks, thống nhất tên "Luyện nhiều bài" ở mọi nơi.
- Thu gọn giao diện thiết lập luyện tập và Luyện nhiều bài bằng cách đưa Nhóm kiến thức, Loại kiến thức và chiều Chữ → Cách đọc vào mục Tùy chỉnh (giữ nguyên giá trị mặc định).
- Rút gọn mô tả năm chế độ luyện còn một dòng ngắn (không quá 12 từ mỗi chế độ).

## 1.3.1 · 17/12/2026

- Làm rõ trạng thái khóa trong hộp Đưa vào lịch ôn: hiển thị nhãn "Chưa xác nhận", thông báo số thẻ bị khóa kèm nút "Mở phần kiểm tra" đi thẳng tới mục kiểm tra và tự mở phần xác nhận, khóa nút "Chọn tất cả" khi chưa có thẻ nào được xác nhận.
- Thu gọn thẻ bài ở trang chủ: nguồn sách hiển thị gọn một dòng theo tên ngắn kèm tag khi thiếu nguồn và chi tiết trong tooltip; phân biệt trực quan ba nút Mở bài (primary), Luyện tập (secondary) và Thẻ ôn (kiểu nhấn thứ ba hỗ trợ chế độ tối); sửa link sao lưu nội tuyến không bể dòng.
- Dọn các nút và thông tin thừa trên trang chủ và thanh điều hướng; chuyển thông tin phiên bản ứng dụng, bộ học liệu và từng bài xuống mục Phiên bản ở cuối Cài đặt; giữ lối vào Dữ liệu trên máy trong Cài đặt.
- Cải thiện trang Ôn hôm nay và Cài đặt ôn: trạng thái trống gồm 3 bước cùng nút "Mở Bài 1", đổi nhãn hàng chờ và hạn mức dễ hiểu hơn, chuyển mục tiêu ghi nhớ (%) và ghi chú FSRS-7 vào mục Nâng cao.
- Đơn giản hóa bảng bắt đầu buổi học ngắn (mặc định nút "Học N mục tiếp theo", đưa tùy chọn lọc vào Tùy chỉnh), đổi nhãn lưu câu viết/luyện nói tránh hiểu nhầm có người chấm và thống nhất thuật ngữ hiển thị.

## 1.3.0 · GitHub Pages · 17/12/2026

- Phát hành web theo phạm vi đã được chủ dự án xác nhận. Bộ 11.0 gồm 20 bài, 5.032 mục và 461 trang thuộc ba sách. Không dùng hồ sơ cá nhân làm dữ liệu khởi tạo.
- Chuyển tài nguyên sang địa chỉ tương đối. Mở đường dẫn gốc để tiếp tục, giữ liên kết đến thẳng bài, sách, luyện tập và phục hồi. Thêm báo tiến trình kiểm dữ liệu và nút sao chép link chung.
- Dựng trang bằng GitHub Actions. Đối chiếu danh sách, kiểm băm và mô hình. Kiểm Chrome ở đường dẫn con với hai hồ sơ trống. Không thay đổi mã mục, lược đồ sao lưu hay cách tính lịch.

## 1.2.0 · 17/12/2026

- Giữ câu và danh sách trong lúc tra. Thêm đánh dấu mục hiện hành, điều hướng theo bộ lọc, khôi phục focus và chế độ toàn màn hình khi hẹp.
- Đưa Ôn hôm nay lên điều hướng, thu gọn tiến độ, nguồn, thiết lập luyện, bảng từng bài và mục lục sách. Tách vùng đọc khỏi nút điều khiển.
- Giữ bộ lọc khi xem lại lỗi, cảnh báo nháp chỉnh sửa, sửa Escape ở hộp ghi danh. Cập nhật kiểm thử trình duyệt.
- Bản cá nhân có lối mở Windows riêng và kiểm dấu bản mở. Bản chung tiếp tục hỗ trợ bài thử, nhập thủ công và học ngoại tuyến.

## 1.1.0 · Thư viện cá nhân

- Thêm kệ sách, điều hướng PDF, nhảy theo bài, phóng to và quay về câu đang làm.
- Cấp học liệu theo tín hiệu lúc chạy. Giữ bản chung độc lập, dùng lại nhập lô, lịch và bảo vệ hồ sơ trống.
- Thêm xem trước cập nhật từ bộ kèm và kiểm tra bản ghi đồng thời. Giữ nguyên định dạng sao lưu.

## 1.0.0 · 16/12/2026

- Thêm bộ khởi động tĩnh Windows, kiểm tệp theo băm, giữ địa chỉ học và tách ứng dụng khỏi học liệu.
- Thêm gợi ý học tiếp, chặng ôn, đề 20 và 50 câu. Chọn lại cặp khi xung đột hai vế và lọc mặt hỏi trùng.
- Cho xem trước và phục hồi tệp cứu cũ, thêm bản sao lớn có kiểm từng phần. Giữ dữ liệu lịch cũ và trần JSON thông thường.
- Mở rộng kiểm theo phiên bản và băm cấu hình. Dữ liệu kiểm riêng được lưu tách khỏi bản dựng.

## 09 · 16/12/2026

Thêm chọn nhiều bài trong năm chế độ, tiếp tục phiên theo từng nguồn, giải thích có cách đọc, phân tích kết quả theo kỹ năng và bài. Bổ sung kiểm phiên hỗn hợp trong bản sao, chặn ghi từ tab cũ, bảo vệ ngưỡng bản xuất và tách mã màn hình ít dùng. Giữ lịch chung, kho v5 và đường đọc bản sao cũ. Bổ sung kiểm quy tắc nguồn theo phiên bản và thử nghiệm với dữ liệu tự viết.

## 08 · Nhập theo lô

- Kiểm tra lại lịch khi phục hồi trên môi trường JavaScript khác. Chấp nhận sai số dấu phẩy động rất nhỏ ở bốn giá trị tính lại của FSRS, vẫn đối chiếu chính xác thời điểm đến hạn và sự kiện đã lưu.

- Thêm xem trước và ghi nhiều bộ trong một giao dịch, kiểm mốc của thư viện và lịch liên quan. Giữ IndexedDB v5 và bản sao định dạng 3.
- Sắp theo số bài, tiếp tục phiên dở, thêm lựa chọn cho vận dụng và lối so sánh cùng mặt chữ. Giấu gợi ý có thể lộ trọn đáp án điền.
- Hỗ trợ bảng trang rời, phần mở đầu riêng, nguồn không đủ trang và phân biệt phần chỉ mục. Mở rộng hồi quy Chrome, đích bằng chứng riêng, kiểm phiên bản và cấu hình theo cặp.

## 07 · Tiến độ nhóm và thư viện

- Sửa đếm thử lại sau lần trống, tách dấu chưa nhớ, ưu tiên phủ mục khác nhau và giữ thứ tự phiên. Bổ sung bộ lọc phạm vi nguồn và loại.
- Thêm Hôm nay, danh sách cần luyện lại, mục lục chung, nháp trong từng hoạt động và vận dụng có mô tả văn bản.
- Kiểm cấu hình danh mục, biên trang và liên hệ hai chiều. Tách mã giao diện tải theo tuyến. Giữ phiên bản kho, giới hạn và bộ lập lịch.
- Các bộ thử dùng hồ sơ tạm. Ghi bằng chứng cần cờ và thư mục mới, không ghi lại tệp cũ. Thêm test:course và ca khôi phục qua ba hồ sơ.

## Mốc 06 · Phục hồi và học theo từng bộ

- Kho v5 và bản sao định dạng 3. Xuất gọn trước nâng v4, đọc tệp cũ, kiểm cùng quy tắc hai chiều, xem trước sửa liên kết có bằng chứng và phục hồi vào hồ sơ trống.
- Tách nền bất biến và sửa cá nhân, bảo toàn bản đề. Luyện lại các mục còn tương thích, ngăn ghi từ phiên lỗi thời và giữ riêng lịch trùng chờ người học chọn.
- Học mới theo nhóm ngắn, tiến độ theo khả năng trả lời, xác nhận tự nói, ví dụ có ruby, tra tạm và quay về lời giải, chọn bộ và lọc mục chưa trả lời.
- Thêm kiểm tra cấu hình từng nguồn, phục hồi, quy mô và nhiều bộ. Mở rộng đối chứng Chrome, bản sạch và kiểm tra chặn tệp riêng. Giữ cơ chế FSRS và cấu hình lịch cũ.

## 05 · 15/12/2026

- Nâng kho lên v4, giữ demo và năm chế độ luyện. Thêm lớp nội dung dùng chung, nhập riêng có xem trước, tra theo nguồn, ghi chú, chỉnh sửa và quay lại nền cũ.
- Bổ sung xác nhận mục tiêu và chọn thẻ độc lập, hàng chờ nhiều bộ, lịch tách theo mục tiêu, phát hiện thay đổi liên tab. Giữ nội dung lúc làm và chữ ký cũ.
- Sửa kiểm tra hai trạng thái Luyện viết không hợp lệ. Thêm xuất v3 trước nâng, bản sao v4 có SHA-256 và xác thực quan hệ với lịch sử. Xem [kiến trúc](ARCHITECTURE.md) và [kế hoạch thử](TEST_PLAN.md).

## Giai đoạn 04 · Ôn theo lịch

- Khóa ts-fsrs 6.0.1, dùng FSRS-7 và yêu cầu Node từ 24.0.0. Thêm 32 mẫu ôn theo nghĩa, chiều và kỹ năng. Giữ ngân hàng station-03.1, các lượt tự do và sổ lỗi tách khỏi lịch.
- Thêm chọn thẻ, Ôn hôm nay, dự báo theo hạn, hạn mức ngày Việt Nam, bốn mức tự chấm, tiếp tục phiên, hoàn tác bằng sự kiện bù, xem lịch sử, tạm dừng và cách ly.
- Nâng IndexedDB lên v3 không thay khóa cũ. Thêm giao dịch chống trùng, kiểm tra xung đột và bản sao tiến độ cho hồ sơ trống. Hỗ trợ xuất v2 trước nâng cấp.
- Bổ sung kiểm thử đồng hồ và Chrome trên hồ sơ tạm, hồi quy v1 và v2, lỗi ghi, hai tab, sao lưu, màn hẹp, zoom và kiểm tra riêng tư trên chín kho. Không thay đổi chính sách phục vụ tệp hoặc danh mục riêng.

## 14/12/2026 · Giai đoạn 03

- Thêm 28 câu hỏi tự biên soạn cho 7 kỹ năng của bài nhà ga và 5 chế độ luyện. Giữ nguyên gói bài đọc, ID các lần xuất hiện, Tự diễn đạt và màn đối chiếu danh mục.
- Tách dữ liệu mặt hỏi, chấm theo dạng chữ, lời giải, tự đánh giá, lượt làm lại và kết quả đầu. Thêm chọn phạm vi, phiên dở, đánh dấu, lịch sử lỗi theo kỹ năng và liên kết về tin nhắn.
- Nâng IndexedDB lên phiên bản 2. Giữ kho điểm đọc, thêm phiên luyện, sự kiện, sổ lỗi và sao. Ghi theo giao dịch và chặn phiên bản cũ. Không tạo hạn ôn.
- Bổ sung kiểm thử mô hình và Chrome trên hồ sơ tạm, gồm nâng cấp, phục hồi, hai thẻ cùng ghi, IME mô phỏng, ảnh mặt hỏi, riêng tư và bản sao sạch. Điều chỉnh nhãn Tiếp tục học trong kịch bản 02 và chuyển nơi ghi ảnh hồi quy mới sang thư mục riêng của 03.

## 14/12/2026 · Giai đoạn 02

- Bổ sung ứng dụng React, TypeScript strict, Vite, Tailwind và HashRouter cùng lockfile npm. Có trang chủ, thư viện, không gian học, dữ liệu trên máy và cài đặt. Giữ cổng cố định, tách gốc phục vụ khỏi hồ sơ riêng.
- Tự biên soạn tình huống đổi điểm hẹn, từ, ngữ pháp, Kanji có nguồn, ví dụ song ngữ và lời xác nhận mẫu. Lưu điểm dừng theo ID vào IndexedDB. Thêm chế độ sáng tối, bật tắt riêng Furigana và nghĩa Việt, tra cứu bằng bàn phím.
- Cho xem danh mục do người dùng chọn trong bộ nhớ, đếm, lọc và tra vị trí nguồn. Giữ nguyên trạng thái kiểm chứng của mốc 01 và tách khỏi bài thử.
- Mở rộng kiểm tra phạm vi tệp trong [công cụ riêng](../tools/check.py), giữ các phép thử lỗi cũ. Thêm kiểm thử mô hình, Chrome, bản sao sạch và kiểm tra dev, preview, dist với dấu giả lập. Có [hướng dẫn Windows](../README.md).

## 14/12/2026 · Giai đoạn 01

- Lập thư mục dự án mới, quy tắc làm việc và loại trừ kho riêng. Thêm yêu cầu, chuẩn nội dung, kiến trúc, lộ trình và kế hoạch kiểm thử.
- Kiểm tra bản quét tại máy, lập biên bản nguồn và phạm vi. Ghi danh mục bài mẫu, bảng đối chiếu và báo cáo trong kho riêng. Kết quả đếm và tình trạng xác minh thuộc báo cáo đó.
- Thêm công cụ Python để kiểm tra, tái tạo bảng và thử các trường hợp dữ liệu sai. Chưa có ứng dụng, bộ lập lịch, gói phụ thuộc hoặc quy trình phát hành.
