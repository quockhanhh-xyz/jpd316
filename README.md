# JPD316 · Tiếng Nhật trung cấp

**[Vào học ngay](https://quockhanhh-xyz.github.io/jpd316/)** · [Chọn bài](https://quockhanhh-xyz.github.io/jpd316/#/) · [Luyện nhiều bài](https://quockhanhh-xyz.github.io/jpd316/#/mix) · [Ôn hôm nay](https://quockhanhh-xyz.github.io/jpd316/#/review)

Mở bằng Chrome, Edge hoặc Safari hiện đại có kết nối mạng. Người học không cần tài khoản, tải mã nguồn, cài Node.js hay chạy lệnh. Lần đầu trang kiểm tra 20 bài rồi mở Bài 1. Những lần sau dùng cùng đường dẫn để trở lại phiên ôn, buổi luyện hoặc vị trí đang học. Bấm **JPD316** ở góc trên để về kệ.

## Học và ôn

- Bấm một từ trong hội thoại để tra nghĩa. Bật cách đọc và nghĩa Việt trong Cài đặt. Xem chỉ dẫn nguồn bằng chữ (sách, phần, nhóm và trang in đối chiếu) trong mục **Nguồn chi tiết**.
- Chọn **Luyện tập** để luyện theo một bài hoặc chuyển sang **Luyện nhiều bài** (có đề 20 hoặc 50 câu). Dùng **Cần luyện lại** để xem lỗi và mục chưa nhớ.
- Muốn ôn theo lịch FSRS, kiểm tra đáp án, xác nhận mục tiêu rồi chọn thẻ. Trang **Ôn hôm nay** hiển thị lịch riêng của bạn theo giờ Việt Nam.
- Kệ có 20 bài với 5.032 mục kiến thức (Từ vựng, Ngữ pháp, Kanji và tình huống hội thoại). Bản online chỉ phân phối dữ liệu học có cấu trúc và chỉ dẫn nguồn bằng chữ, không phát hành ảnh quét sách.

## Giữ tiến độ

Ứng dụng lưu tiến độ, lịch, lỗi sai và ghi chú trong trình duyệt đang dùng. Những người dùng chung một hồ sơ trình duyệt có thể thấy chung dữ liệu. Dùng hồ sơ riêng để học độc lập. Tránh chế độ ẩn danh nếu muốn giữ kết quả. Khi xóa dữ liệu trang web, bạn có thể mất tiến độ. Trang tĩnh không đồng bộ giữa các thiết bị và không gửi bài làm về kho mã.

**Nếu đã học ở bản Windows, hãy chuyển dữ liệu trước khi mở link Vào học lần đầu.**

1. Mở bản cũ bằng hồ sơ đang học, vào **Sao lưu và phục hồi** rồi xuất bản sao. Giữ tệp riêng vì nó chứa dữ liệu cá nhân và chưa mã hóa.
2. Trong một hồ sơ trống trên máy đích, mở thẳng [trang phục hồi](https://quockhanhh-xyz.github.io/jpd316/#/review/backup). Nếu đã bắt đầu học ở địa chỉ mới, dùng một hồ sơ trình duyệt khác còn trống.
3. Bấm **Chọn bản sao**, kiểm tra thông tin rồi chọn **Phục hồi vào hồ sơ trống**. Đối chiếu lịch, ghi chú và phiên dở. Giữ lại bản gốc tới khi đã kiểm tra xong.

Khi đổi thiết bị từ bản web, dùng cùng quy trình và xuất bản sao tại [trang sao lưu](https://quockhanhh-xyz.github.io/jpd316/#/review/backup).

## Dành cho người duy trì

Trang dùng React, TypeScript, Vite, IndexedDB và ts-fsrs. Kho có mã ứng dụng, tài liệu kỹ thuật, các kiểm thử và bộ học 11.0 đã được chủ dự án cho phép công khai. Quyền đối với tài liệu học và các thành phần bên thứ ba thuộc các chủ sở hữu tương ứng. Xem [thông báo giấy phép thư viện và phông chữ](https://quockhanhh-xyz.github.io/jpd316/licenses.txt).

Với Node.js 24 và Chrome, chạy các lệnh sau từ thư mục gốc kho mã.

```sh
npm ci
npm run lint
npm test
npm run build
npm run test:pages
npm run preview
```

Lệnh build kiểm kiểu, dựng ứng dụng, kiểm 21 tệp dữ liệu bản nhẹ (`course/index.json` và 20 gói trong `course/books/`) theo SHA-256, đối chiếu nội dung chuẩn hóa của cả 20 gói (5.032 mục) và đảm bảo không có ảnh sách/PDF trong `dist/` trước khi phát hành (mốc 1.3.0 lịch sử từng kiểm 482 tệp kèm 461 ảnh trang). Lệnh test:pages mở Chrome với hồ sơ tạm dưới đường dẫn con /jpd316/. Dùng npm run build:demo để dựng riêng bản mẫu cho các kiểm thử lịch sử. Các công cụ đóng gói Windows và kiểm nguồn đời trước chỉ phục vụ bảo trì phiên bản cũ.

GitHub Pages dùng GitHub Actions. Mỗi lần đẩy lên main, [quy trình phát hành](.github/workflows/pages.yml) kiểm thử và chỉ đưa thư mục dist đã xác minh lên web. Không đóng gói tệp nhật ký, hồ sơ trình duyệt, bản sao lưu, PDF gốc hoặc thư mục local. Không sửa trực tiếp dist. Xem [kiến trúc](docs/ARCHITECTURE.md), [kiểm thử](docs/TEST_PLAN.md) và [nhật ký](docs/CHANGELOG.md).
