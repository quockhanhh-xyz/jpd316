# Nhật ký thay đổi

## Chưa phát hành · Mốc C (Bổ sung Kanji Tập 2 cho Bài 11–20 & nâng cấp an toàn)

- Trích xuất, đối chiếu mục lục gốc và tích hợp trọn bộ **Kanji Tập 2** (`「できる日本語」準拠 漢字たまご 中級2`, `source: "k2"`, 103 trang PDF, SHA-256 `16122973b16446cde616290bdbce62145e506b2d77bde6a4f238cf5dcf2d5d51`) cho đủ 10 bài (Bài 11–20, 40 nhóm, **352 chữ đích** từ № 357 đến № 708, **53 mục chỉ đọc `読める`**, **957 mục tiêu luyện mới**), không đưa PDF hay ảnh trang sách vào Git hay `dist/`.
- Bảo toàn đủ **293 chữ Kanji SGK cũ** ở Bài 11–20: gộp cùng bài **31 chữ** (giữ nguyên ID, `sense`, nguồn `s` và mục tiêu cũ, bổ sung `ref` của `k2`), thêm mới **321 chữ Kanji `k2`** và **53 mục chỉ đọc `read`** (`targets: []`), tách bạch hoàn toàn Tập 1 (`k`) và Tập 2 (`k2`) trong chi tiết nguồn trong khi gom chung nhãn lọc `Sách Kanji`.
- Bổ sung công cụ sinh dữ liệu tái lập và bất biến theo băm (`tools/kanji2.mjs`), nâng bộ dữ liệu nhẹ `course/index.json` lên phiên bản **12.0** (21 tệp xác minh, **5.406 mục**, **13,21 MiB**, tăng 0,80 MiB so với bản 11.0 nhẹ) và khóa kiểm chứng trong `tools/pages.mjs`.
- Nâng cấp an toàn cho người học cũ (`app/src/books.ts`, `app/src/collectionView.tsx`, `app/src/batchImport.tsx`): tự động di chuyển `confirmed` khi gói mới chỉ bổ sung nguồn `k2` mà không đổi nghĩa/đáp án/đề, giữ nguyên sao/ghi chú/lịch FSRS, vẫn khóa yêu cầu xác nhận lại khi nghĩa/đáp án thay đổi; thêm lối cập nhật trực tiếp **"Cập nhật từ bộ có sẵn"** kèm nút **"Để sau"** và tự bỏ qua gói cá nhân có phiên bản cao hơn.
- Bổ sung kiểm thử đơn vị `tests/upgradeC3.test.ts` và cập nhật `tests/pagesLight.test.ts`, `tests/sourceFilters.test.ts`.

## Chưa phát hành · Mốc B (Bản web nhẹ, chỉ giữ kiến thức và chức năng học – ôn)

- Tách chỉ mục nhẹ `course/index.json` (`mode: "knowledge"`, `schema: 2`, ~11 KiB) cho bộ 11.0, bỏ danh sách 461 ảnh trang sách khỏi phát hành online và kiểm soát `tools/pages.mjs` đúng 21 tệp dữ liệu (~12,42 MiB, kiểm SHA-256, byte, `digest(pack)`, tổng 5.032 mục, chặn mọi `.jpg`/`.pdf`/`dist/course/pages/` trong `dist/`). Giữ nguyên 100% nội dung, ID và băm của 20 gói `course/books/01.json`–`20.json`.
- Tách `Prepare` ra mô-đun riêng `app/src/prepare.tsx`; siết `vite.config.ts` không cho phục vụ `/course/pages/*.jpg`; bỏ theo dõi 461 ảnh `course/pages/*.jpg` khỏi Git (`git rm --cached`) và thêm `/course/pages/` vào `.gitignore` trong khi giữ nguyên bản gốc cục bộ.
- Cập nhật trải nghiệm thay thế trình đọc ảnh: kệ tập trung vào bài học, thêm lối tắt `Từ vựng · Ngữ pháp · Kanji` ngay trên thẻ bài, bỏ khối "Đọc sách" / nút "Đọc từ đầu" ở bản nhẹ, thay liên kết ảnh bằng chỉ dẫn nguồn dạng chữ có số trang in đối chiếu.
- Biến đường dẫn cũ `#/reader/:source/:page` thành bộ định tuyến nguồn có ích: dẫn thẳng tới bài liên quan (kèm mục kiến thức trên trang), cho chọn khi trang nằm giữa hai bài (ví dụ `s/27`, `s/9`, `k/59`), hoặc trả về thư viện/vị trí trước khi trang không xác định — không gọi ảnh JPEG, không 404 và không điều hướng nhầm Bài 1.
- Bổ sung kiểm thử `tests/pagesLight.test.ts` và cập nhật `tests/pages.mjs`, `AGENTS.md`, `README.md`, `docs/ARCHITECTURE.md`, `docs/TEST_PLAN.md`.

## Chưa phát hành · Mốc A (Đồng bộ nguồn & rút gọn màn ôn)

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
