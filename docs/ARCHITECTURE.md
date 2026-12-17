# Kiến trúc JPD316

## Chưa phát hành · Mốc B (Bản web nhẹ không kèm ảnh quét sách)

Chỉ mục `course/index.json` chuyển sang lược đồ v2 (`mode: "knowledge"`, `schema: 2`) chỉ giữ metadata nguồn (`id`, `title`, `ja`, `note`, `sha256`, `totalPages`) và danh mục 20 bài (`bytes`, `sha256`, `hash`, `origins`), không chứa mảng `pages` giả hay đường dẫn JPEG. `app/src/included.ts` hỗ trợ xác thực chặt lược đồ nhẹ (`z.strictObject` từ chối trường `pages`) đồng thời giữ tương thích đọc gói cục bộ đời cũ có ảnh. `tools/pages.mjs` xác minh đúng 21 tệp dữ liệu (`course/index.json` + 20 gói `course/books/01.json`–`20.json`, 5.032 mục, dưới 15 MiB) và chặn mọi `.jpg`/`.pdf` trong `dist/`.

`Prepare` được tách sang `app/src/prepare.tsx` để độc lập với `app/src/reader.tsx`. Trên bản nhẹ (`!hasImages(library)`), kệ bài học không hiện khối đọc ảnh, bổ sung lối tắt trực tiếp tới `Từ vựng / Ngữ pháp / Kanji` trên mỗi thẻ bài; liên kết cũ `#/reader/:source/:page` đi qua `resolveLegacyPage()` đối chiếu `pageMap`, `refs` và `origins` để dẫn tới bài phù hợp hoặc cho người học chọn khi trang giao giữa hai bài. 461 ảnh cục bộ trong `course/pages/` được bỏ theo dõi khỏi Git (`git rm --cached`) và liệt kê trong `.gitignore`; các số đếm 482 tệp / 461 trang ở mục 1.3.0 là mốc lịch sử.

## Chưa phát hành · Mốc A (Lọc nguồn dùng chung & thẻ FSRS gọn)

Mô-đun `app/src/sourceFilters.ts` chuẩn hóa việc lọc theo sách nguồn (`s` → SGK, `w` → Workbook, `k`/`k2` → Sách Kanji, giữ tên gốc với nguồn lạ hoặc gói nhập mã trùng), nhãn phần đã gom đồng nghĩa (giữ nhóm đường tra S/W/K làm `Liên kết trong bài` thay vì sinh thêm nguồn giả) và số nhóm (kể cả nhóm 0 = `Mở đầu`). Mọi phép lọc kiểm trên **cùng một ref** (`refMatches` / `unitMatchesFilter` / `primaryRef`) và truy ngược từ câu hỏi về mục gốc (`questionMatchesFilter`) trước khi phân bổ câu ở cả luyện một bài lẫn `planMix`.

Luồng **Luyện phần này** lưu bản mô tả phạm vi ngắn hạn (`PracticeHandoff`) vào bộ nhớ tab (`navigation.tsx`) thay vì đưa văn bản tìm kiếm cá nhân vào URL; `drillSetup.tsx` ánh xạ `itemIds` sang ID câu đã duyệt trong ngân hàng cùng `stamp` (`Filter.only`) và chặn chạy nhầm cả bài nếu ngữ cảnh bị mất sau tải lại. Không thay đổi lược đồ IndexedDB v5, `pathSchema` của `books.ts`, `scheduler.ts` hay dữ liệu `course/` bộ 11.0.

## 1.3.0 · Trang tĩnh

Bản GitHub Pages tách khỏi thư mục chạy Windows. Dữ liệu công khai duy nhất là bộ 11.0 đã được chủ dự án xác nhận. Sau khi Vite dựng bản mẫu, tools/pages.mjs kiểm SHA-256 chỉ mục, ràng buộc từng tài nguyên, kiểm lược đồ bài và băm chuẩn hóa. Chỉ sau khi kiểm đủ, bước này gắn dấu data-pages vào HTML. Các chỉ dẫn về máy chủ và dữ liệu cá nhân trong tài liệu các mốc trước mô tả bản cũ.

Trang dùng đường dẫn tương đối và HashRouter. Không có máy chủ Node trên môi trường học. Trình duyệt kiểm byte và băm sau khi tải từng gói, kiểm từng ảnh khi đọc. Mã phiên, lịch, ghi chú và tệp phục hồi vẫn ở trình duyệt. Nút chia sẻ chỉ sao chép đường dẫn gốc. Đường dẫn trống mở phiên theo ưu tiên của kệ, còn đường dẫn có hash giữ nguyên đích. Đọc kệ hoặc mở thẳng trang phục hồi không ghi gói vào hồ sơ trống.

Khi cập nhật học liệu phải được cho phép công khai bản mới, soát lại bộ, cập nhật băm chỉ mục và các số kiểm soát. Không bao giờ đưa cả thư mục nguồn cá nhân vào quy trình phát hành.

## 1.2.0 · Vị trí đọc và điều hướng

Navigation đặt chế độ khôi phục thủ công khi bộ định tuyến đang hoạt động và hoàn lại giá trị cũ khi rời ứng dụng. Mỗi mục lịch sử có vị trí trang và các phần mở. Các màn học sở hữu vùng cuộn riêng. Trạng thái tức thời, gồm từ tìm, dòng mốc, độ lệch, vị trí lời giải và nháp chỉnh sửa, chỉ nằm trong bộ nhớ tab. Bản đồ dùng chung giới hạn 240 khóa, xóa khóa cũ nhất khi đầy. Không đặt văn bản cá nhân hoặc chuỗi đối tượng quay lại trong lịch sử mới.

Màn học dùng cùng một cây danh sách hoặc hội thoại khi mở giải thích. Lần chọn đầu tạo một mục lịch sử, đổi dòng thay mục hiện tại. Nút đóng kiểm tra nguồn nội bộ và có đích trong ứng dụng khi mất ngữ cảnh. Lớp tra cứu chỉ khóa nền khi kích thước thật của vùng học buộc phải xếp một cột. Mỗi tab bài nhớ bộ lọc riêng theo bài, nội dung hoặc phiên bản lưu. Hoàn vị bằng ID và độ lệch trước khi dùng tọa độ đơn thuần. ResizeObserver điều chỉnh theo thay đổi kích thước. Thao tác cuộn cập nhật mốc mới.

Place của bài thật dùng scroll cho cột nguồn và panelScroll cho giải thích. Với điểm cũ, ưu tiên đường dẫn và ID, giới hạn tọa độ trong vùng mới và đưa dòng đích vào tầm nhìn. Không thể suy ra chính xác từng pixel của bố cục cũ. Hủy bộ hẹn khi thay điểm và không ghi từ tab đang ẩn. Không đổi lược đồ sao lưu, công thức FSRS, điều kiện ghi danh hay bộ câu hỏi.

Bản mở cá nhân chỉ dùng điểm móc data-resume-study trên hành động được ứng dụng chọn sau khi mở lịch. Cảnh báo giữ nguyên trên kệ. Bản dựng chung không kèm bộ mở hoặc sách.

## 1.1.0 · Cấp bộ kèm lúc chạy

Máy chủ riêng trên loopback đưa dấu băm chỉ mục vào trang chính khi trả lời. Bản dựng chung không chứa dấu này. Chỉ yêu cầu tài nguyên cùng nguồn theo mã đã chốt. Máy chủ so băm trước khi trả từng tài nguyên. Trình đọc kiểm lại byte, giải mã trang đang mở và thu hồi URL tạm khi đổi trang.

BooksProvider ghép đầu phiên bản đã lưu với gói còn thiếu đã qua packFile và changes. Mã bản đầu ổn định theo băm nội dung chuẩn hóa. Chỉ khi bắt đầu học hoặc ghi lần đầu, importBooks kiểm ảnh chụp đầu phiên bản và trạng thái thẻ rồi ghi nguyên lô trong IndexedDB. Tab thua giao dịch chỉ chấp nhận kết quả trùng mã, băm, phiên bản và lần sửa. Lịch, sao lưu, tiến độ và cơ chế xác nhận mục tiêu dùng kho hiện hữu. Thư mục cá nhân và bản sao tiến độ có vòng đời riêng.

## 1.0.0 · Phân bổ câu và lưu chuyển hồ sơ

HashRouter và IndexedDB tiếp tục dùng chung origin cũ. Chọn mục tiêu độc lập bằng đường tăng trong đồ thị bài và đích, sau đó luân phiên qua bài. Ghép cặp dùng hai vế chuẩn hóa, loại ngữ cảnh mơ hồ, tìm ghép tối đa rồi thử hoán đổi đại diện với ngân sách 4.096 bước và tối đa sáu cặp. Đây là giới hạn tìm kiếm độ phủ. Giữ mã cục bộ và ảnh chụp phiên đã chạy.

Hồ sơ dài có mục lục cố định 4 KiB, các phần 4 MiB, SHA-256 từng phần và toàn bộ. Dữ liệu không nén có trần 96 MiB. Đầu vào JSON thường giữ trần 64 MiB. Tất cả đi qua kiểm tra mô hình, lịch và giao dịch phục hồi vào kho trống. Băm phục vụ đối chiếu toàn vẹn, không mã hóa dữ liệu.

Bộ chạy Node chỉ lắng nghe 127.0.0.1 trên cổng 5173. Máy chủ đối chiếu băm trước khi nạp vào bộ nhớ, chỉ trả tệp có tên trong danh mục của bản dựng. Chạy lần hai đối chiếu mã bản phát qua HEAD. Cổng bị chiếm thì báo lỗi, giữ nguyên tiến trình khác.

## 09 · Phiên có nhiều nguồn

Kho v5 giữ 12 store và bản sao 3. Phiên cũ dùng edition như trước. Phiên hỗn hợp lưu editions theo deckId của từng bài đóng góp và giữ localId trên câu. Khóa trong phiên là deckId/localId, đi cùng bối cảnh và bản nguồn đã lưu. Tách khóa này khỏi đích sư phạm dùng khi rút câu và khóa lịch. Chỉ so tương đương câu đọc giữa bài khi kỹ năng, lời dẫn, mặt chữ và tập đáp án chuẩn hóa trùng nhau. Chọn đại diện qua ghép bài với đích độc lập, sau đó chia vòng, ưu tiên mục khác và mục yếu. Ghép loại cả mặt trái và phải trùng, tối đa sáu cặp.

Một bản ghi phiên giữ trật tự, nháp, lượt và kết quả. Khi ghi, đối chiếu các đầu bộ liên quan và phiên bản ghi trong cùng giao dịch. Tiến độ từng bài lọc theo câu. Kiểm bản sao phải phục dựng được nguồn, quan hệ cha, lượt và bối cảnh từng câu. Người đọc bản cũ có thể chưa hiểu trường mới. Luyện tự do không tạo sự kiện ôn. Tách màn hình ít dùng thành phần tải theo yêu cầu.

## 08 · Ranh giới nhập

[Thành phần xem trước](../app/src/batchImport.tsx) đọc tuần tự tối đa 20 tệp, tổng 48 MiB, từng gói 12 MiB. Giới hạn tổng giảm bộ nhớ đối tượng khi giải mã. Danh mục vẫn 5 MiB và bản sao 64 MiB. Dữ liệu đến từ FileList do người dùng chọn. Mọi quyết định gắn với bộ, ID, nghĩa và trường. Bỏ tệp sẽ tính lại lô. [Giao dịch nhập](../app/src/books.ts) kiểm phiên bản đầu của cả thư viện và bản sửa thẻ trước khi thêm lịch sử và cập nhật đầu bộ. Chỉ thông báo cho tab khác khi giao dịch hoàn tất.

[Bảng trang](../app/src/pageMap.ts) chứa trạng thái và bộ ba PDF, nửa, số in. Trình đọc gói và danh mục cùng kiểm thứ tự, biên, chẵn lẻ và tư cách thành viên. Cặp phát hành được so thêm với cấu hình biên tập độc lập. Mã trình duyệt không mang bảng đáp án. Gói cũ thiếu bảng vẫn dùng quy tắc ban đầu.

## 07 · Dữ liệu của một lượt

[progress.ts](../app/src/progress.ts) lọc theo bộ, mục, mã nghĩa và câu tương thích. Chỉ đọc các lượt trong phiên, tránh đếm lần thứ hai từ bảng sự kiện. Điểm đầu giữ nguyên. Trạng thái chưa nhớ, lỗi cần sửa và số kỹ năng đã thử được tính riêng. Với các lần trả lời trong cùng phiên, thứ tự ghi được giữ cả khi đồng hồ máy lùi.

[drillPlan.ts](../app/src/drillPlan.ts) tìm cách ghép mục với mục tiêu độc lập trước khi thêm kỹ năng. [journey.tsx](../app/src/journey.tsx) lưu mã lượt, phạm vi, thứ tự và các mục đã xem trong lượt. Phần tổng kết lọc bằng mã lượt. Lượt cũ thiếu mã không được gán lịch sử phỏng đoán.

Giữ IndexedDB v5, 12 kho và định dạng xuất 3. Những trường mới trong reading và bộ lọc phiên đều tùy chọn. Chữ ký đề tách nháp hiện hành khỏi đề đã thay đổi. Xung đột bản sửa nháp được chặn trong giao dịch có kiểm tra bản đang dùng. Xem tạm từ lời giải không thay dấu đọc. [Trang chủ](../app/src/shelf.tsx) lấy lịch từ queue chung. Nội dung học, cài đặt luyện tập, lịch và phục hồi tải theo tuyến khi cần. Các trang vẫn hoạt động độc lập với danh mục nhập tạm.

## Mốc 06 · Kho v5 và tệp định dạng 3

[Chuỗi bản lưu](../app/src/history.ts) giữ 12 kho. Trong books, mỗi nền có SHA-256 duy nhất. Mỗi lần sửa có stamp bất biến, rev liên tiếp theo bộ và parent trỏ lần sửa ngay trước. previous trỏ bản trước lần đổi học liệu. Bản thay đổi lưu trường sửa, trường gỡ, xác nhận mới hoặc đã rút và thứ tự khi cần. heads trỏ stamp đang dùng. Phiên luyện giữ edition. Một ghi chú giống hệt không tạo lần lưu mới. Quay lại nền cũ tạo bản mới qua cùng phép so ba phía, giữ lịch sử và trường riêng tương thích.

Đường nâng v1 đến v5 dùng giao dịch nâng IndexedDB. Đọc và nén v4 tại chỗ trong giao dịch, không chờ mạng hay phép băm ở giữa. Xuất trước nâng bằng tab mới ở #/backup-v4 mở kho không yêu cầu phiên bản mới, chỉ đọc và nén trong bộ nhớ. Tệp đưa ra là định dạng 3, database 5. Vẫn đọc tệp 1 của kho 2 và 3, tệp 2 của kho 4. Không hạ phiên bản kho bằng nút quay lại học liệu.

[Kiểm tệp](../app/src/backup.ts) dùng chung cho xuất và nhập. Với định dạng 2 và 3, kiểm mã, số hàng và bản nền trước chuyển đổi. Dựng chuỗi lịch sử, kiểm liên kết, đối chiếu đề và phát lại sự kiện ôn. [Luyện lại](../app/src/retry.ts) chọn nguồn hợp lệ trong bản hiện hành theo bộ, mục tiêu, nghĩa và điều kiện chấm. [Sửa bản sao](../app/src/repair.ts) chỉ thay tham chiếu khi chứng minh được lượt sai ở bản cũ. Kiểm lại toàn bộ bản đề nghị sửa với mã mới. Người dùng xác nhận trước khi tải tệp đã sửa. Đích phải trống, kể cả tùy chọn hiển thị. Tệp không mã hóa. Giới hạn vẫn là 64 MiB.

[Lượt học ngắn](../app/src/journey.tsx) nằm trong reading theo từng bộ, lưu ID hoạt động, thứ tự mục, bước, thời điểm và stamp. Đối chiếu mục tiêu khi nội dung thay đổi. Trạng thái điều hướng giữ vị trí danh sách và đường về lời giải khi tra tạm. Tiến độ trả lời lấy mục có câu khả dụng và hoạt động có câu đã kiểm. Tách nhóm tài liệu khỏi hoạt động theo mã. Đọc cả từ tương đương dùng mã do biên tập gán. Nếu nhiều thẻ cùng mục tiêu, người học chọn lịch hoạt động và giữ nguyên các chuỗi sự kiện.

## Mốc 05 · Cấu trúc trước khi nâng kho v4

[Định dạng và bộ chuyển](../app/src/pack.ts) trả Deck, ngân hàng, điểm xuất phát và mẫu ôn dùng chung với demo. [Thư viện](../app/src/bookContext.tsx) tải bản đang dùng theo từng gói. Tuyến học riêng chứa deck, bài, hoạt động, câu, tab, neo và mục dưới dạng mã. [Trình đọc](../app/src/packView.tsx) lưu điểm đọc tại reading. Chỉ mục của bài chưa nhập không sinh thẻ. Câu hỏi v1 của gói có bản nội dung đã chụp khi tạo phiên. Chữ ký phụ thuộc mục tiêu, đáp án, quy tắc chấm, phương án và tình trạng kiểm tra. Phiên cũ tra theo UUID bản lưu, kể cả khi đổi bài.

[Điều phối phiên bản](../app/src/books.ts) thêm bản bất biến vào books, khóa stamp và chỉ mục deck. heads trỏ tới bản đang dùng của từng deck. Khi cập nhật, so số sửa và dấu bản đang dùng, so danh sách ID và số sửa thẻ cùng bộ trong giao dịch ghi. JSON dự kiến và lựa chọn xung đột nằm trong bộ nhớ. Hủy hoặc đóng trang trước commit không có bản tạm cần xóa. Không ghi đè bản cũ. Trường sửa riêng có item, sense, field, base, value, deleted, at, rev. Việc lưu toàn bản tăng dung lượng theo số lần sửa. Chỉ tạo mục cá nhân với ID riêng. Ẩn mục tự tạo giữ lịch, muốn dùng lại thì khôi phục ở phần Thêm từ cá nhân.

Khóa lịch riêng gồm deck, mục, nghĩa, chiều, kỹ năng, mục tiêu và dấu biến thể. Luôn so thêm chữ ký ngữ nghĩa đầy đủ khi sử dụng. ID câu và sao tách theo bộ. Hàng chờ hợp tất cả các bộ. Đổi gói kiểm tra lại chữ ký và xác nhận, không tự chuyển một lịch sang đáp án khác. Dữ liệu hiện hành được kiểm tra qua heads trong giao dịch lịch, kể cả khi trình duyệt không nhận thông báo liên tab. Sự kiện chỉ thêm, nên khi số bản ghi dưới khóa ghi trùng bộ nhớ có thể dùng lại chuỗi đã tải. Nếu khác, đọc lại. Hẹn theo hạn và nửa đêm, nhịp giây kiểm đồng hồ, dự báo bốn mức chỉ hiển thị khi lật.

Bản sao v2 của định dạng jpd316-progress ứng với database 4. counts liệt kê 12 kho, versions ghi từng bộ đang dùng. Tính SHA-256 trên UTF-8 của JSON không khoảng trắng sau khi bỏ checksum, sắp khóa object đệ quy theo thứ tự JavaScript, giữ nguyên thứ tự mảng và ISO UTC. Mã này phát hiện thay đổi, không xác thực tác giả. Khi đọc chỉ chuyển kiểu ngày của thẻ, trước và sau sự kiện và log. Cần kiểm các tham chiếu và chạy lại FSRS trước ghi. Bản định dạng 1 vẫn đọc kho 2 hoặc 3. Xuất trực tiếp trước nâng ở #/backup-v2 và #/backup-v3.

LocalStorage nằm ngoài giao dịch IndexedDB. Lỗi đặt tùy chọn làm hủy giao dịch và nếu giao dịch hủy sau khi đặt thì ứng dụng cố gỡ giá trị vừa thêm. Nếu máy tắt giữa hai thao tác và chỉ còn tùy chọn ở đích, dùng một hồ sơ trống khác với bản sao đã cất. Không xóa kho nguồn.

## Ôn theo lịch ở mốc 04

[Điểm vào](../app/src/main.tsx) giữ HashRouter và gói demo. [Tổng quan](../app/src/review.tsx) dùng `#/review`, `#/review/cards`, `#/review/settings`. [Phiên ôn](../app/src/reviewPlayer.tsx) chỉ đưa UUID của phiên vào `#/review/run/:id`. [Hộp chọn](../app/src/enroll.tsx) dùng chung ở nơi đã được phép xem nội dung. [Ánh xạ](../app/src/reviewCards.ts) dùng ID nghĩa, chiều thực tế, kỹ năng và nghĩa từ ghép cho thẻ âm riêng. Xem [chuẩn nội dung](CONTENT_GUIDELINES.md). Chữ ký `station-03.1` và `issueKey` được giữ nguyên. Không quét lịch sử tự do để sinh thẻ.

### Bộ lập lịch

[Lớp tích hợp](../app/src/scheduler.ts) dùng `ts-fsrs@6.0.1` (MIT, Node từ 24.0.0), mô hình FSRS-7. [Hướng dẫn](https://open-spaced-repetition.github.io/ts-fsrs/guide/quick-start), [cấu hình](https://open-spaced-repetition.github.io/ts-fsrs/guide/scheduler/default-scheduler) và [mã nguồn](https://github.com/open-spaced-repetition/ts-fsrs) được đối chiếu với README, kiểu và kết quả chạy của bản cài. Dùng `await DefaultScheduler` trước khi mở giao dịch. `newCard` nhận khóa đã chuẩn hóa. `preview` trả bốn lựa chọn. `review` dùng thời điểm kiểm tra trong giao dịch ghi. Không cần gói huấn luyện hoặc CDN.

FSRS-7 dùng 34 trọng số mặc định, ngày phân số, `enableFuzz=false`, `enableShortTerm=true`, học 1 phút và 10 phút, học lại 10 phút, tối đa 36.500 ngày, khoảng tốt nghiệp 1 ngày. Giữ `allowModelOverride=true` theo thư viện, vì thế khoảng thực có thể khác bước cấu hình. `desiredRetention` mặc định 0,9, nằm trong khoảng mở (0, 1). Đổi mục tiêu chỉ tác động khi chấm sau đó. Giữ nguyên cấu hình hiệu lực do thư viện trả về. Không lược bỏ `stabilityFast`, trạng thái, bộ đếm, trường bước hoặc nhật ký.

### Lưu và xử lý đồng thời

Kho `jpd316-study` nâng lên **v4** bằng [storage.ts](../app/src/storage.ts). Thêm kho theo `oldVersion` để tạo mới, nâng thẳng v1, v2 hoặc v3. Giữ khóa và bản ghi của tất cả kho đã có. Thông báo khi bị chặn, tự tiếp tục khi kết nối cũ đóng. Không xóa kho. `jpd316:display` vẫn chỉ chứa ba tùy chọn đọc.

| Kho bổ sung | Dữ liệu |
|---|---|
| `cardStates` | Khóa `id`, chỉ mục `card.dueAt` và `card.state`, số sửa đổi, nguồn ngữ cảnh ưa dùng, phiên bản, mã nghĩa, tạm dừng, cấu hình và toàn bộ thẻ |
| `reviewEvents` | Khóa UUID, chỉ mục ngày và thẻ, chỉ mục duy nhất cho `target` của sự kiện bù. Lưu `source=srs`, phiên, thời gian UTC, múi giờ, hạn cũ, trước và sau, con trỏ trước, cài đặt, mức và `revlog` khi chấm |
| `reviewSessions` | UUID, số sửa đổi, con trỏ thẻ và phiên bản đang mở, mặt, bỏ qua, mục trước, ID có thể hoàn tác, kết thúc |
| `reviewSettings` | Một khóa `preferences`. Giới hạn mới, ôn cũ, mục tiêu, ngày mở thêm và số sửa đổi. Chỉ ghi sau thao tác chủ động |

[Giao dịch](../app/src/reviewStore.ts) kiểm tra các kho trong cùng phạm vi ghi, kiểm tra phiên, thẻ, cài đặt và suất ngày rồi mới áp dụng. Ghi thẻ, thêm sự kiện và cập nhật phiên trong một giao dịch. Chỉ đổi mặt hoặc thẻ sau `oncomplete`. Chặn nhấn lặp bằng khóa trong bộ nhớ và kiểm tra số sửa đổi tại kho. Hoàn tác một bước theo phiên tạo sự kiện bù, trả ảnh trước cùng số sửa đổi tăng đơn điệu. Nếu thẻ đã đổi thì từ chối. Các lượt bị bù bị loại khỏi số liệu và hạn mức. Với bộ demo nhỏ, ứng dụng đọc toàn bộ lịch sử ôn để kiểm tra nhất quán. Thời gian đọc tăng theo lịch sử.

[Hàng chờ](../app/src/reviewPlan.ts) nhận thời gian tuyệt đối, chỉ chọn `dueAt ≤ now`. Học lại → học → ôn cũ theo hạn → mới. Ưu tiên mục khác trong cùng nhóm khi có thể. Không đổi hạn để giãn câu. Tách tạm dừng, cần kiểm tra, chờ vì giới hạn, bỏ qua và tương lai. Quá hạn từ ngày trước là tập con của phần đã đến giờ. Đếm suất theo trạng thái trước lượt. Ngày Việt Nam dùng `Asia/Ho_Chi_Minh`, nửa đêm UTC+7. [Điều phối](../app/src/reviewContext.tsx) hẹn cập nhật khi đến hạn, ngày mới, nhịp giây, khi hiện lại, đổi tiêu điểm và nhận BroadcastChannel. Kênh chỉ báo thay đổi, dữ liệu có hiệu lực nằm trong IndexedDB.

### Sao lưu tiến độ

[Xuất và kiểm tra](../app/src/backup.ts) đọc cả JSON `jpd316-progress` phiên bản 1, khóa `database` là 2 hoặc 3. [Màn sao lưu](../app/src/backupView.tsx) có tuyến vào trực tiếp `#/backup-v2` để đọc năm kho trước khi mở ứng dụng v4. Tuyến `#/review/backup` đọc mười hai kho. Không đọc danh mục. Dữ liệu ngày của thư viện đi qua structured clone trong kho và chuỗi ISO UTC trong JSON. Khôi phục `dueAt`, `lastReviewAt`, `reviewTime` thành Date.

Zod kiểm tra hình dạng, phiên bản, khóa, các liên kết và cấu trúc phiên. Đối chiếu cấu hình, trạng thái, chuỗi trước và sau, kết quả và nhật ký bằng API gốc. Không dùng kết quả tự do để tính lại lịch. Chỉ sau khi kiểm tra và người học xác nhận mới thử ghi. Kiểm tra mọi kho rỗng trong giao dịch rồi dùng `add`. Từ chối hồ sơ đã có tùy chọn. LocalStorage nằm ngoài IndexedDB, nên nếu giao dịch hủy thì bỏ tùy chọn vừa đặt. Hai cơ chế không có cam kết nguyên tử chung khi hệ điều hành tắt đột ngột. Không gộp bộ học liệu.

## Luyện tự do ở mốc 03

HashRouter mở `#/practice` để chọn bài, `#/practice/run/:id` để làm, `#/results/:id` để xem kết quả và `#/errors` để chữa lỗi. ID phiên là UUID. Đường dẫn không chứa câu trả lời. Khi xem câu từ kết quả, trạng thái điều hướng giữ lối quay về. Màn xem ngữ cảnh này không ghi thay điểm đọc.

| Thành phần | Trách nhiệm |
|---|---|
| [Ngân hàng](../app/src/demo/drills.ts) | Khai báo và xác thực bằng Zod. Dùng ID của gói hiện có. Lưu ID hoạt động, câu liên quan, nghĩa và lần xuất hiện. Đọc hiểu dùng hoạt động và mục tiêu riêng. |
| [Chọn câu](../app/src/drillPlan.ts) | Giao phạm vi, nhóm và kỹ năng. Xáo bằng hạt giống. Trộn dạng nếu khả dụng, loại cặp trùng ở mỗi cột. Tách mặt hỏi và lời giải. |
| [Chấm](../app/src/grade.ts) | Chuẩn hóa theo quy tắc nhập. Tách sai dạng chữ, đọc, mẫu câu, chọn nhầm và bỏ trống. So phần khác nhau bằng tiền tố và hậu tố chung. |
| [Phiên](../app/src/drillSession.ts) | Lưu bản câu hỏi, chữ ký nội dung, bộ lọc, ngữ cảnh, thứ tự ID và phương án, bước, câu đang gõ đã xác nhận, cờ xem lại, hai cột ghép, thẻ đã lật và lượt sửa. Kiểm tra phiên bản, nội dung và ID trước khi dùng lại. Tính kết quả từ lượt đầu. |
| [Chọn chế độ](../app/src/drillSetup.tsx), [làm bài](../app/src/drillPlayer.tsx), [kết quả và lỗi](../app/src/drillReview.tsx) | Tách màn chọn, câu hỏi, xác nhận nộp, kết quả và lịch sử. Chỉ dựng lời giải khi được phép. Dùng phần tử điều khiển gốc và bỏ qua Enter đang ghép hoặc trong 220 ms sau compositionend. |
| [Điều phối](../app/src/drillContext.tsx) và [giao dịch](../app/src/drillStore.ts) | Cập nhật giao diện trong bộ nhớ, xếp hàng ghi theo thứ tự, báo khi còn đang lưu. Xung đột phiên bản yêu cầu nạp lại. Nếu lưu trữ không khả dụng, chỉ làm việc trong bộ nhớ. |

### Nâng kho dữ liệu

[Mở kho](../app/src/storage.ts) ở phiên bản 2. Hồ sơ mới tạo `sessions` với khóa `deck` rồi thêm các kho bên dưới. Hồ sơ v1 giữ nguyên `sessions` và toàn bộ điểm đọc. Không xóa database khi nâng cấp.

| Kho | Khóa | Dữ liệu |
|---|---|---|
| `runs` | `id` | Phiên luyện, số sửa đổi, thời điểm và trạng thái kết thúc |
| `attempts` | `id` | ID phiên kết hợp số sửa đổi và ID câu. Nguồn `free`, chế độ, thời gian, câu trả lời, kết luận và ngữ cảnh |
| `mistakes` | `key` | Gói, mục, nghĩa và kỹ năng. Với đọc hiểu, dùng ID mục tiêu thay nghĩa. Giữ các sự kiện sai và lần trả lời sau đó |
| `stars` | `key` | Mục được đánh dấu, độc lập với lịch sử trả lời |

Kiểm tra phiên bản hiện lưu ngay trong giao dịch ghi. Từ chối ghi khi phiên đã kết thúc hoặc số sửa đổi khác dự kiến. Ghi trạng thái phiên, thêm ID sự kiện duy nhất và cập nhật lỗi trong cùng giao dịch. Nộp đề chỉ có hiệu lực từ bước xác nhận, mỗi câu ghi một sự kiện. Các lượt tự đánh giá không ghi lỗi tự động. Không dùng localStorage cho câu trả lời. Không tạo kho hoặc sự kiện lập lịch.

## Ranh giới

Mốc 02 chạy tại máy với React 19, TypeScript strict, Vite 7 và Tailwind 4. [Điểm vào React](../app/src/main.tsx) dùng HashRouter cho `#/`, `#/library`, `#/data`, `#/settings` và `#/learn/:lesson/:activity/:sentence/:tab/:step/:occurrence/:item`. Hai ID tùy chọn cuối dùng `-` khi vắng. Tuyến học hiện phục vụ một gói demo. Từ khóa tìm, nội dung câu, vùng cuộn và đường dẫn tệp không đi vào hash.

[Cấu hình Vite](../vite.config.ts) dùng gốc `app`, tắt publicDir và envDir, giới hạn hệ thống tệp, từ chối liên kết trong cây ứng dụng và chặn đường dẫn ngoài nhóm tài nguyên cần thiết ở cả dev và preview. Chỉ lắng nghe 127.0.0.1 với strictPort. Cache của Vite ở node_modules. Đầu ra dist không bật source map. Chính sách nội dung giới hạn kết nối ở cùng nguồn và WebSocket Vite tại máy. Mọi liên kết từ điển được mở có chủ đích trong thẻ khác và bỏ referrer.

## Phiên đọc và dữ liệu ở mốc 02

- [Bộ xác thực demo](../app/src/model.ts) dùng Zod để đọc [gói nhà ga](../app/src/demo/station.json). Mỗi đoạn đánh dấu có ID lần xuất hiện và vị trí UTF-16 trong câu. Kiểm tra lại văn bản ghép, thứ tự ruby, ID nguồn, mục, nghĩa, ví dụ và đường ngược tới hội thoại. Đổi thứ tự mảng không đổi ID.
- [Không gian học](../app/src/learn.tsx) giữ câu và lần xuất hiện qua các lượt tra liên quan. Lịch sử lưu vị trí theo khóa điều hướng trong bộ nhớ. Khi phục hồi, tìm ID, kiểm tra vị trí cuộn rồi đưa điểm neo vào vùng nhìn nếu cần. Mất mục thì trở về câu còn hợp lệ và báo người đọc. Không ghi đè điểm dừng bằng liên kết hỏng. Esc bỏ qua phím khi đang nhập hoặc ghép ký tự.
- Mốc 02 khởi tạo IndexedDB `jpd316-study` phiên bản 1, kho `sessions` khóa `deck`. Ghi bài, hoạt động, câu, tab, bước, mục, lần xuất hiện, offset và hai vị trí cuộn. LocalStorage `jpd316:display` chỉ giữ `dark`, `ruby`, `vi`. Kho bị chặn thì phiên vẫn dùng được trong bộ nhớ. Điểm đọc dùng lần ghi cuối giữa các thẻ. Từ mốc 03, phiên luyện có kiểm soát phiên bản riêng.
- [Đọc danh mục](../app/src/catalog.ts) và [màn hình đối chiếu](../app/src/data.tsx) chỉ nhận File do người học chọn. Giới hạn 5 MiB, schema 1, tối đa 15.000 dòng và 100 vị trí mỗi dòng. Kiểm tra kiểu, ID, tham chiếu, thứ tự nhóm, trang PDF, mặt trang, trang trống, bảng ánh xạ trang đơn và độ lệch trang đôi. Không truy cập tệp nguồn được khai trong JSON. Việc đối chiếu dấu vân tay và biên sách tại máy thuộc công cụ Python.
- Số lượt từ bằng số dòng ở các danh sách từ, biểu đạt, bài tập từ và chú thích. Số nghĩa là số giá trị `senseId` khác nhau trong cùng phạm vi. Nhóm chỉ đọc độc lập với chữ đích. Dòng ngữ pháp và dấu hiệu trong workbook có loại riêng. Việc đóng hoặc rời trang hủy bản xem, không gửi nội dung sang kho phiên.

Gói tĩnh chỉ nhận danh sách đầu vào cho phép gồm mã, tài nguyên có quyền và demo tự viết. Không dùng thư mục cha làm gốc phục vụ. Không quét kho riêng, kể cả lúc phát triển, tạo source map, cache, lập chỉ mục tìm kiếm hay chạy CI. Không tải học liệu qua mạng. Người dùng chọn tệp riêng qua bộ chọn tệp, ứng dụng đọc tại máy. Không ghi nội dung vào URL, telemetry hoặc log. Lưu trữ gắn với origin và hồ sơ trình duyệt, phải nhắc sao lưu trước khi đổi địa chỉ hoặc xóa dữ liệu.

## Hợp đồng dữ liệu chung và thiết kế dài hạn

Thẻ, lượt ôn, nhập chính thức, di trú, xuất và khôi phục bộ riêng dưới đây chưa được triển khai trong mốc 02.

JSON UTF-8 có `schemaVersion` cho cấu trúc và `datasetVersion` cho lần phát hành. Khóa gói bền vững, ID bất biến khi đổi thứ tự hoặc sửa lỗi chính tả. Dùng khóa mới khi thay nghĩa, lưu ánh xạ di trú. Danh mục khảo sát dùng `sources`, `coverage`, `lists`, `items` và `path`. Đây là dữ liệu kiểm kê riêng, chưa đủ làm gói thẻ.

| Thực thể | Khóa và quan hệ |
|---|---|
| Nguồn | sourceId, tên, dấu vân tay, cấp, phiên bản và căn cứ. Vị trí gồm source, pdf, side, printed, zone |
| Bài và hoạt động | ID nguồn và bài, mục tiêu, group và order cục bộ. Quan hệ tương ứng giữa nguồn có loại và căn cứ riêng |
| Dòng | id, type, list, lesson, group, order, ja, senseId, locations[], origin, transcription, note, reviewEligible. Tách bản chép và giải thích |
| Nghĩa | senseId trỏ nhóm dòng cùng nghĩa. Trong gói học có mục từ, cách đọc theo ngữ cảnh, mẫu nối, ví dụ, liên kết nhiều chiều và trạng thái duyệt từng trường |
| Thẻ | Khóa duy nhất (deckId, itemId chuẩn, senseId, direction, skill). Mỗi nghĩa và chiều hỏi có lịch riêng. Dòng lặp đã hợp nhất dùng cùng mục chuẩn |
| Phiên và lượt | sessionId, mode, hàng ID, con trỏ, bước, lựa chọn còn dở, lượt thử, trạng thái trước và sau, mốc UTC cùng múi giờ. Chống ghi lặp bằng eventId |

## Lưu và phục hồi dự kiến cho bộ học đầy đủ

IndexedDB tách các kho `datasets/items`, `overlays` (ghi chú, sửa cá nhân và bản gốc đã dựa vào), `sessions`, `attempts/errors`, `reviewEvents` và `cardStates`. LocalStorage chỉ giữ tùy chọn nhẹ như màu và hiện cách đọc. Khi đổi bước, lưu con trỏ và trạng thái mở đáp án. Dùng số sửa đổi để phát hiện hai tab ghi cùng thẻ, tải lại trạng thái mới trước khi chấm.

1. Kiểm tra kích thước, JSON, phiên bản hỗ trợ, ID, tham chiếu, quyền, phạm vi trang và xung đột trước khi nhập. Dữ liệu văn bản được kết xuất như văn bản. Chặn script và đường dẫn ngoài. Hiện số thêm, đổi, trùng, mất liên kết và bản xem trước.
2. Sao lưu trước khi chuyển đổi. Đối chiếu ba phía giữa bản gốc cũ, bản gốc mới và chỉnh sửa riêng. Giữ ghi chú và lịch khi ID và nghĩa còn tương thích. Đổi nghĩa, tách, gộp hoặc mất ID thì giữ bản cũ trong vùng chờ, không gán lại lịch tùy tiện. Yêu cầu xử lý xung đột rõ ràng.
3. Ghi vào vùng tạm rồi chuyển bản hoạt động trong giao dịch nguyên tử. Lỗi lược đồ, hết dung lượng hay mất điện giữ nguyên bản cũ. Xuất bản sao riêng có phiên bản, danh sách kho và mã kiểm tra. Thử phục hồi vào kho tạm, đối chiếu số mục, ghi chú, phiên và hạn trước khi thay thế.

## Nguyên tắc lịch ôn từ thiết kế ban đầu

Chọn thư viện FSRS đã kiểm tra giấy phép, API, phiên bản và kết quả trên chuỗi đánh giá cố định. Khóa phiên bản, lưu cấu hình và trạng thái của thư viện theo thẻ. Không viết lại thuật toán. Lượt tự do chỉ ghi lịch sử luyện. Chỉ phiên ôn đã mở đáp án và có tự chấm hợp lệ mới gọi bộ lập lịch. Lưu sự kiện cùng trạng thái mới, hạn cũ, ảnh trạng thái trước và con trỏ trong một giao dịch. Hoàn tác ghi sự kiện bù và trả trạng thái trước nếu chưa có lượt mới hơn. Nối lại phiên không phát lại lượt chấm.
