# Bài 8 · Hai cách đọc cần sửa trong lần duyệt học liệu tiếp theo

**Trạng thái — Chờ duyệt gói mới.** Cả hai mục chỉ tra của bộ 12.0 đang dùng ひ ở cuối 誕生日. Cách đọc đề nghị là たんじょうび theo [bảng từ vựng Marugoto của Japan Foundation](https://www.marugoto.jpf.go.jp/assets/docs/download/pre_intermediate/MarugotoPre-IntermediateVocabularyIndex_EN.pdf#page=14). Âm Hán Việt **ĐẢN SINH NHẬT** vẫn giữ nguyên.

| Mục | ID | Kana trong gói | Kana đề nghị |
| --- | --- | --- | --- |
| お誕生日 | `u-task-c94cfe025c01` | おたんじょうひ | おたんじょうび |
| お誕生日おめでとうございます | `u-box-ec6459c0f226` | おたんじょうひおめでとうございます | おたんじょうびおめでとうございます |

## Mốc đối chiếu

Bài `jp-l08`, gói 1.1.2, Git blob `2252fce053e3f0732de590b1662bbd28100d74ed`. Hai khóa nghĩa lần lượt là `sn-task-c94cfe025c01` và `sn-box-ec6459c0f226`. PR Hán Việt giữ nguyên cả 21 JSON của bộ 12.0. Ứng dụng vẫn hiện kana của bản gốc cho đến khi có gói mới.

## Kiểm tra khi cập nhật

1. Theo [quy trình duyệt](CONTENT_GUIDELINES.md), đối chiếu hai mục ở nguồn, sửa kana, kiểm các ví dụ và nhờ người duyệt độc lập xác nhận. Giữ ID, nghĩa, vị trí tra cứu và trạng thái chỉ tra.
2. Tạo bản gói mới, cập nhật phiên bản, kích thước, SHA-256 và chỉ mục đồng bộ. Đối chiếu quyết định theo từng khóa rồi tạo lại [bảng Hán Việt](HAN_VIET.md) và kiểm lại nguồn. Giữ đường đọc theo phiên bản cũ. Không sửa tệp trong dist.
3. Thử trên hồ sơ mới và hồ sơ có sao, ghi chú, nháp, phiên luyện và phiên lật đang dở. Xác minh tìm kiếm kana mới, vị trí trong bài, chữ Nhật, âm ĐẢN SINH NHẬT và đọc lại bản cũ. Không sinh thẻ chấm điểm cho hai mục chỉ tra. Đối chiếu học liệu và chạy lại kiểm thử trước khi đưa gói vào phát hành.
