# Hán Việt theo từ · HV-01 đến HV-03

Mốc dữ liệu dành cho bộ 12.0. Chỉ `word` và `lookup` có Hán tự mới có thể nhận dòng âm. Từ, cách đọc tiếng Nhật, nghĩa và trạng thái chỉ tra vẫn lấy từ gói học. Một âm chỉ gợi nhớ mặt chữ, đôi khi rất khác nghĩa của cả từ. Ví dụ `お問い合わせ` có hai chữ 問 và 合, âm VẤN HỢP và nghĩa “liên hệ hỏi thông tin”.

## Tra âm theo mục và phiên bản

```ts
import type {StudyModel,Unit} from '../app/src/pack.ts'

function detail(m:StudyModel,x:Unit,models:StudyModel[],stamp?:string){
  return m.hanViet(x,{models,stamp})
}
```

- Dùng **chính đối tượng** đang hiển thị từ `m.units`. Ví dụ với một kết quả thư viện gọi `hit.model.hanViet(hit.unit)`. Không dùng bản chép rời, thẻ, dữ liệu thô từ `book.pack.items` hoặc chỉ chữ Nhật để tra. Khi chỉ cần dòng âm hoặc lập chỉ mục tìm kiếm, dùng `m.hanViet(x)?.text`. Với phiên lịch sử, nạp đúng Book lưu theo stamp, dựng bằng `historicalModel(book)`, tìm đúng ID và sense trong model ấy rồi truyền stamp của phiên. Phiên trộn có stamp riêng từng bài.
- Khi kết quả là `undefined`, bỏ cả dòng âm, phân tích và khoảng cách dành cho chúng. Kiểm tra quyền hiện âm tại nơi hiển thị. Giữ ẩn trước khi lật, trên phương án A–D và trong đề chưa nộp.
- `text` là một dòng chữ hoa NFC. Mỗi phần trong `parts` có `glyph` là mặt chữ gốc, `index` đếm điểm mã từ 0, `start` và `end` để dùng với `x.ja.slice(start,end)`. `sound` là âm đã chọn, `meaning` là gợi nghĩa ngắn của chữ, `radical` gồm số và hình bộ Khang Hy, `strokes` là số nét theo mục tiếng Nhật. `on` và `kun` là cách đọc của chữ, có thể rỗng. Không suy cách đọc trong từ từ hai danh sách này. Dùng nguyên `x.kana` cho cả từ.
- `repeatOf` là chỉ số trong `parts`, có thể bằng 0. Dấu 々 mượn âm và dữ kiện của chữ ngay trước. Dùng `parts[p.repeatOf ?? i].glyph` để đặt tên đích tra. Ký hiệu 〆 ở hai mục không được đổi thành 締. Dấu ngắt, tiền tố kana, số, ngoặc và chữ Latin không đóng góp âm. Đọc tất cả mặt chữ có thật, kể cả phần trong ngoặc. Không thay chính tả, thêm chữ hoặc rút gọn tên riêng.
- `target` tùy chọn gồm deckId, itemId, sense và stamp. Truyền `models` theo thứ tự thư viện để mở rộng tìm đích ngoài bài. Ưu tiên thẻ Kanji cùng bài được liên kết đúng, rồi thẻ cùng bài, sau đó bài khác đã nạp. Kiểm lại stamp và sự tồn tại trước khi mở. Chỉ liên kết nếu âm phù hợp, có xét chính tả KÍ/KÝ, KĨ/KỸ, KÌ/KỲ. Có thể xem thông tin chữ khi không có đích. Không tự cài bài hoặc tạo thẻ.
- Bảng gắn trực tiếp với mã JavaScript của ứng dụng. Không tải rời theo bài. Mỗi model có chỉ mục theo ID, tạo vào lần tra đầu và giữ theo vòng đời mảng `units` bằng WeakMap. Không lưu thêm vào IndexedDB hay bản sao. Giữ quy ước dựng model mới khi sửa. Mô hình khác, phiên khác, chữ, nghĩa hoặc kana đã sửa, mục riêng, mục chưa đối chiếu, hay dữ liệu sai cấu trúc đều không lấy dòng gốc. Ghi chú riêng không đổi kết quả.
- Gói cũ chỉ khớp khi toàn bộ định danh phiên bản và hash vẫn khớp. Nếu cần hỗ trợ thêm phiên bản, lưu bộ quyết định và bảng tra riêng theo hash, kiểm lại trước khi mở rộng. Không áp bảng mới lên gói chỉ trùng ID.

## Học mới và tra cứu ở HV-02

- Tại `/study/:deck/*`, `Reader` truyền model của bài cho `Gloss` trong `gloss.tsx`. Cùng một đường hiển thị phục vụ nhóm Học mới, mở theo dòng và liên kết đến chi tiết. `.vHeadword` chứa tiêu đề Nhật, `.vHanLine[lang=vi]` rồi kana. Nghĩa và từ loại ở dưới. Phần dài cuộn trong `.vDetailBody`. Nút điều hướng nhóm nằm ngoài vùng cuộn.
- `storage.ts` đọc `jpd316:display` qua `displayOptions`. Chỉ `hanViet` (mặc định bật) chi phối âm và phân tích theo từ. Trong `Row` còn cần `hanVietInList` (mặc định tắt). Công tắc phụ giữ giá trị khi bị vô hiệu hóa. `vi`, `ruby`, `dark` và `auto` giữ nghĩa riêng. Tab Kanji vẫn dùng dữ liệu học thuật sẵn có.
- Bản sao v4 (database 6) nhận hai trường boolean tùy chọn, bản cũ thiếu trường sẽ dùng giá trị mặc định lúc phục hồi. Bản sao cũ xuất theo định dạng cũ chỉ có `dark`, `vi`, `ruby`. Không thay khóa hay phiên bản IndexedDB. Trình đọc v4 đời trước có thể từ chối bản sao chứa trường mới do kiểm tra chặt.
- Truyền model vào `matchUnitWithReason(unit, normalizeQuery(query), model)`. Khóa âm theo từ tồn tại trong bộ nhớ riêng theo model, không dùng để chấm. Khớp đầy đủ xếp trước khớp một phần. Lý do `hanViet` không chứa văn bản âm. Lúc dựng kết quả phải xét lại cả hai công tắc. Chỉ tra cứu không làm phát sinh câu hỏi.

## Khi ôn và xem lại ở HV-03

- `hanAnswer.ts` dùng lại `readingFor` và `StudyModel.hanViet`. Với `questionReading`, xác định bản của từng bài trong phiên, đối chiếu ngữ cảnh mục và tìm câu gốc qua ID cục bộ. Kiểm lại chữ ký, chiều, câu nguồn của bài viết và nghĩa. Phương án được chọn không tham gia tra cứu. Thiếu nguồn khớp thì bỏ phần bổ sung.
- `scheduledReading` chỉ nhận mẫu thẻ từ vựng hợp lệ thuộc model đang dùng. Không suy từ ghép từ thẻ chữ đơn. Giữ nguyên các trường của FSRS. `AnswerLookup` trong `answerLookup.tsx` dùng chung `HanParts` với màn đọc. Nút tra của Ôn ngay là phần tử cùng cấp với nút lật.
- Hiện âm ở mặt đã lật, phần chữa khi sai hoặc không trả lời, phần chữa viết và chi tiết sau lượt. Đề tổng hợp cần đã chấm và lưu. Câu chọn đúng vẫn chỉ báo **Chính xác**. Khi tắt tùy chọn, đóng tra cứu và giữ nội dung gốc. Không thêm trường vào câu hỏi, lịch sử hoặc dữ liệu thẻ.

### Quy tắc khi thay đổi giao diện

1. Kiểm quyền xem đáp án ở màn gọi trước khi lấy âm. Nếu chưa lật, chưa công bố lời giải, đang làm đề chưa nộp hoặc đang dựng lựa chọn A–D, bỏ hẳn dòng âm và công cụ tra khỏi DOM, kể cả tên trợ năng và gợi ý. Không truyền âm qua dữ liệu của câu hỏi. Luôn kiểm `options.hanViet` trước khi hiển thị.
2. Lấy đúng unit trong model của phiên, kể cả khi gói đã thay đổi. Dùng `model.hanViet(unit,{models,stamp})` như trên. Chỉ đặt một dòng âm cạnh từ Nhật đã được phép hiện. Khi đổi mục, mặt hoặc phiên, tháo phần cũ và đặt lại trạng thái mở bằng khóa gồm phiên bản, ID và nghĩa.
3. `HanAnalysis` trong `app/src/hanAnalysis.tsx` nhận `word`, `reading`, `models` và `renderCard(unit,source)`. Đặt ngoài nút lật, liên kết và vùng nhận chạm của thẻ. `renderCard` chỉ đọc. Mẫu hiện có dùng `Gloss` cho Kanji. Không gắn thêm hành động đánh dấu đã xem, thêm thẻ hoặc chấm điểm.
4. Màn đọc dùng `location.state.hanCard` trên cùng đường dẫn để Back đóng hộp thoại. Kiểm lại cơ chế Back và các phím tắt của từng màn trước khi tái dùng. Khi tương tác trong phân tích, giữ phím Enter, Space và Escape cho lớp đang mở, tránh lật, chấm hoặc chuyển câu. Thử với lịch sử cũ, đổi phiên, mất đích Kanji, nhiều tab và màn nhỏ.

## Lịch sử màn hình và phương án quay lui

Mỗi lần mở phân tích và thẻ Kanji ở vùng trả lời có bước điều hướng riêng. Khóa màn gốc giữ trạng thái lọc và vị trí. Mã tạm của nút tra chỉ tồn tại trong lượt hiển thị đó. Khi rời mặt thẻ hoặc tắt âm, Forward không được hiện lại câu cũ. Nút đóng và Escape dùng cùng bước lùi với trình duyệt.

Bản đầy đủ v4 cho kho v6 vẫn là mặc định. Trước khi quay lại bản `778b8c2`, giữ cả bản đầy đủ và xuất thêm **bản tương thích** từ bản HV. Trình đọc cũ chỉ nhận `dark`, `vi`, `ruby` và `auto`. Chọn các trường này trước khi tính checksum, giữ nguyên các kho và dùng lại bộ xác minh. Nếu đã quay lại mà chỉ có bản đầy đủ, dùng bản HV đã kiểm trong hồ sơ trống riêng để đọc và xuất lại. Không sửa tệp bằng tay, hạ phiên bản IndexedDB, xóa hồ sơ đang dùng hay ép nhập đè.

Nếu phát hiện lộ đáp án, sai lịch hoặc không truy cập được phiên, dừng phát hành. Khi được phép, phục vụ lại bản dựng đã kiểm của `778b8c2` cùng bộ 12.0, đối chiếu SHA triển khai và chỉ mục, mở lại bài, lịch và kiểm bản tương thích trong hồ sơ thử riêng. Giữ nguyên hồ sơ gốc.

Sau khi dựng Pages, chạy `npm run test:han-merge`. CI tự tạo dữ liệu thử. Kiểm riêng với một bản cũ đã dựng từ Git bằng `npm run test:han-merge -- --previous=<đường-dẫn-dist-cũ>`. Có thể thêm `--capture` để ghi ảnh, phép đo vào thư mục cục bộ.

## Từ quyết định biên tập đến ứng dụng

[`items.tsv`](../tools/hanViet/items.tsv) chứa mỗi khóa bài, ID và sense đúng một lần. Chỉ mục khóa SHA-256 của toàn bộ bộ học và từng gói. Điều đó ràng buộc từng hàng với đúng `ja`, `kana`, `vi`, loại và thứ tự đã soát. Kiểm thêm dấu thứ tự khi chạy, giữ nguyên băm của gói. [Bảng chữ](../tools/hanViet/glyphs.tsv) dùng cặp chữ và âm. Cột nguồn dùng cho âm, cột lý do ghi quy tắc chọn. Gợi nghĩa do dự án biên soạn. Trường Nhật, số bộ và nét lấy từ đúng mặt chữ Nhật trong KANJIDIC2. Giữ cách đọc thông dụng theo trường ja_on/ja_kun không đánh dấu cũ, bỏ dấu chấm ngăn okurigana, đổi vị trí tiền hoặc hậu tố thành 〜, gộp trùng. Không suy âm Nhật từ một biến thể khác.

| Trạng thái | Ý nghĩa |
| --- | --- |
| checked | Đã đối chiếu bằng dữ liệu từ điển và quy tắc biên tập theo ngữ cảnh. Không phải chứng nhận của giáo viên. |
| review | Chờ đối chiếu. Dùng `-` và `missing` hoặc `ambiguous`. Cả mục bị ẩn. Lệnh kiểm tra báo chưa đủ độ phủ. |
| na | Không có Hán tự để đọc. Mã `kana` gồm cả cụm có số hoặc ký hiệu nhưng không có Hán tự. |

`basic` dùng âm đã chọn theo nét nghĩa cơ bản, `sense` chọn trong nhiều ứng viên, `sense-X` ghi rõ chữ đổi âm theo ngữ cảnh, `variant` đối chiếu dạng cũ, `jp` đánh dấu quốc tự hay trường hợp cần phân biệt với cách đọc Nôm. `surface` giữ toàn bộ mặt chữ của cụm, `name` đọc chữ trong tên riêng, `repeat` xử lý 々, `closing` loại dấu 〆 khỏi phần đóng góp âm. Một mục có thể có nhiều đặc điểm. Xem nguồn từng phần trong `audit.json` khi cần.

**Cách đối chiếu**. Với 費 của 参加費 dùng PHÍ theo khoản tiền, 格 trong 性格 dùng CÁCH theo tính cách. Với 予 trong 予約 đối chiếu 豫 theo nghĩa trước, dùng DỰ. Với 伝, 戦, 択 đối chiếu 傳, 戰, 擇. Với 弁 trong 弁護士 chọn 辯 vì biện hộ. 画 trong 絵画 chọn HỌA, trong 企画する chọn HOẠCH. 少 trong 少女 chỉ tuổi trẻ, trong 少子化 chỉ số lượng ít. Với địa danh và chữ do Nhật tạo, dòng âm chỉ là tên gợi nhớ chữ theo quy ước của nguồn. Chẳng hạn 凧 dùng DIỀU theo trường Vietnam của KANJIDIC2. Đây không phải khẳng định có âm Hán Việt cổ cho mọi quốc tự.

## Nguồn, sử dụng và cập nhật

- Nguồn nghĩa và ngữ cảnh là bộ JPD316 12.0. Mã P chọn theo mục Kanji trong bài. Danh sách ứng viên theo chữ, bài, ID nằm trong `candidates.json` khi chạy báo cáo.
- K dùng trường Vietnam của [KANJIDIC2](https://www.edrdg.org/wiki/index.php/KANJIDIC_Project), định dạng 4, bản 2026-349 ngày 15/12/2026. K-y chuẩn hóa i/y. K-JP ghi âm quy ước dùng để nhớ chữ Nhật. K:X chỉ dùng âm của X sau khi xác nhận liên hệ qua mã JIS ở trường variant và đối chiếu ngữ cảnh.
- Tra chéo cục bộ với [Unihan 17.0](https://www.unicode.org/Public/17.0.0/ucd/) theo [UAX #38](https://www.unicode.org/reports/tr38/). Trường kVietnamese có thể có âm Nôm. Dùng tham khảo, không phân phối dữ liệu Unihan. Băm tệp ZIP đã dùng là `f7a48b2b545acfaa77b2d607ae28747404ce02baefee16396c5d2d7a8ef34b5e`.
- Về các trường hợp viết thay chữ, [Kanjipedia](https://www.kanjipedia.jp/kotoba/0000966800) xác nhận 活発 là cách viết thay cho 活潑. Dùng [HOẠT BÁT](https://hvdic.thivien.net/hv/ho%E1%BA%A1t%20b%C3%A1t) ở Bài 1 và 11, giữ PHÁT trong 発表. KANJIDIC2 cho cả hai âm trên chính mặt chữ 発. Phân biệt với quan hệ dạng cũ qua JIS của 圏 và 蔵. Trong 首都圏 chọn [KHUYÊN](https://hvdic.thivien.net/whv/圈) theo phạm vi, trong 酒蔵 chọn [TẠNG](https://hvdic.thivien.net/whv/藏) theo danh từ chỉ kho. On, Kun và bộ nét luôn theo chữ Nhật đang hiện.
- T đối chiếu lẻ các mục của Từ điển Hán Nôm trên Thi Viện, gồm [任](https://hvdic.thivien.net/whv/任), [延](https://hvdic.thivien.net/whv/延), [締](https://hvdic.thivien.net/whv/締), [頂](https://hvdic.thivien.net/whv/頂), [着](https://hvdic.thivien.net/whv/着), [溶](https://hvdic.thivien.net/whv/溶), [両](https://hvdic.thivien.net/whv/両), [塀](https://hvdic.thivien.net/whv/塀), [政](https://hvdic.thivien.net/whv/政) và [剤](https://hvdic.thivien.net/whv/剤). VT đối chiếu [畑](https://vtudien.com/trung-viet/dictionary/nghia-cua-tu-%E7%95%91) theo nghĩa ruộng cạn, phân biệt [âm Nôm đèn](https://hvdic.thivien.net/whv/畑). Tra cứu ngày 26/12/2026, các trang không ghi số bản. Chỉ đối chiếu thông tin đơn lẻ, không lấy hàng loạt hay sao chép diễn giải.
- KANJIDIC2 thuộc James William Breen và The Electronic Dictionary Research and Development Group. Dữ liệu phái sinh được chia sẻ theo [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Giữ [ghi công và thông báo thay đổi](../tools/hanViet/NOTICE.txt) trong tài liệu và `licenses.txt` trên Pages. Xem [điều kiện của EDRDG](https://www.edrdg.org/edrdg/licence.html). Phần này không cấp lại quyền cho sách hoặc mã nguồn.
- Khi bảo trì, hằng tháng và trước mỗi lần phát hành, đối chiếu bản từ điển mới từ EDRDG với `python tools/hanViet/dictionary.py <tệp-kanjidic2.xml.gz> --compare`. Không có `--compare`, công cụ chỉ chấp nhận đúng bản đã ghim theo SHA-256. Công cụ báo thay đổi ở âm đã chọn, liên hệ biến thể, On/Kun, bộ và nét. Rà ứng viên mới và ngữ cảnh liên quan, cập nhật hai bảng, ID bản, băm, nguồn và thông báo khi đã kiểm. Không nạp từ điển thô vào Git, CI hay dist.

## Chạy lại

Dùng Node 24 theo dự án. Từ gốc kho chạy `npm run han:build` sau khi sửa bảng, rồi `npm run han:check -- --report`. Các báo cáo sinh ở `local/han-viet/HV-01/`. Kiểm bằng `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:pages`, `npm run test:han` và `npm run test:privacy` với JPD_SITE bỏ trống. Có thể thêm `-- --capture` vào `test:han` để lưu ảnh, đặt JPD_BROWSER=msedge nếu có Edge.

Sau khi dựng Pages, chạy `npm run test:study-ui`, `npm run test:hoc-gon` và `npm run test:han-ui`. Lệnh cuối tự tạo máy chủ cục bộ dưới `/jpd316/`, dùng hồ sơ tạm, thử cả phóng to trình duyệt 200%. Thêm `-- --capture` để ghi ảnh và phép đo vào `local/han-viet/HV-02/<trình duyệt>/`. Mặc định dùng Chrome. Với Edge đặt `JPD_BROWSER=msedge`.

Chạy `npm run test:han-review` để thử tự lật, chữa bài, lưu và khôi phục phiên, đề nhiều bài, ôn theo lịch, phím, chạm và thu phóng 125% và 200%. Với `-- --capture`, ảnh và phép đo nằm dưới `local/han-viet/HV-03/<trình duyệt>/`. CI chạy không cần ảnh, bản sao riêng hoặc máy chủ đang mở.

Hai bảng TSV và mã sinh tự chứa trong kho. Không cần chạy Python, lấy lại từ điển hay mở thư mục lộ trình cho các lệnh npm. Kiểm thử so đầu ra với bảng đã lưu, kiểm các liên kết theo toàn kho và 20 bài ở cả model hiện tại và lịch sử. Khi cập nhật học liệu, đối chiếu lại các khóa và nghĩa trước khi duyệt bộ mới. Không tự gán âm cho mục mới bằng cách ghép các ứng viên đầu tiên.
