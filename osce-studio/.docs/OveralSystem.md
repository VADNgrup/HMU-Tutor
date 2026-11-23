# Đánh giá hiện trạng và lộ trình phát triển

> Cập nhật theo code trong repo ngày 23/11/2026. Phạm vi prototype: ôn tập quy trình và nhận diện hình/âm thanh bằng tương tác 2D; chưa phải hệ thống thi OSCE.

## 1. Hiện trạng

Repo hiện dùng Next.js App Router, React, TypeScript và Zod. Mỗi trạm được lưu thành package riêng trong `stations/{id}/` gồm manifest, config, logic khai báo, asset metadata và media; scene dùng chung nằm trong `data/scenes.json`. Microprogram AI được lưu thành ZIP trong filesystem. Thư viện học chạy offline; tạo microprogram cần kết nối OpenAI API.

| Phần | Hiện trạng |
|---|---|
| Trạm | 13 trạm mẫu: 4 tim mạch, 4 hô hấp, 5 chấn thương chỉnh hình; tất cả đang ở trạng thái `draft` |
| Player | Một player dùng chung, mỗi trạm hiện có một tương tác chính |
| Tương tác | `hotspot-sequence`, `sequence`, `audio-count`; `image-region` đã được thêm vào engine để chọn vùng polygon trên ảnh |
| Scene | 12 SVG trong `public/scenes/`; scene X-quang và các sơ đồ gãy xương chỉ là minh họa |
| Asset | Metadata cho audio/image/video/document; 2 minh họa Servier và các PPTX nguồn được gắn vào trạm mới |
| Kiểm tra nội dung | Zod strict schema, kiểm tra tham chiếu scene/asset và vị trí tọa độ; `npm run build` chạy `content:check` trước khi build |
| Tiến độ | Lưu một trạng thái gần nhất cho mỗi trạm trong `localStorage` của trình duyệt |
| Duyệt | Có metadata workflow, chế độ chạy chỉ hiện trạm `published`, và chỉnh trạng thái/tên người duyệt trên trang quản trị; chưa có lịch sử duyệt |
| Quản trị | `/microprograms` quản lý bank trạm hiện có (tìm, lọc, mở thử, sửa metadata, checklist, visual, logic, đáp án và workflow); nhận text, ảnh, audio để OpenAI tạo ZIP độc lập |
| Chia sẻ | `GET /api/microprograms` liệt kê gói; `GET /api/microprograms/{id}/download` tải ZIP từ `storage/microprograms/` |

Hai trạm mới dùng `image-region` với hình đường dẫn khí và bộ xương trích từ PPTX SMART. Vùng chọn là polygon nháp, cần giảng viên xác nhận vị trí và thuật ngữ. Sơ đồ X-quang/gãy xương minh họa không phải phim chẩn đoán.

## 2. Kiến trúc hiện tại và đích gần

Kiến trúc đang đi đúng hướng: trạm là dữ liệu có cấu trúc, scene và asset được quản lý riêng, còn UI tương tác được đăng ký trong engine. Tiếp tục mở rộng qua các interaction type xác định sẵn; không đưa JavaScript tự do vào JSON.

Đích gần cho prototype:

```text
Station
├── mục tiêu, tình huống, yêu cầu, workflow
├── một tương tác luyện tập có cấu hình
├── đáp án và giải thích
├── scene tham chiếu
└── assets có nguồn, giấy phép và trạng thái duyệt
```

Khi một trạm thực sự cần nhiều hoạt động liên tiếp, có thể đổi `interaction` thành `steps[]`. Mỗi bước vẫn dùng một module trong registry. Nhánh điều kiện nên là cấu hình khai báo có schema, chỉ thêm sau khi có kịch bản cần dùng và đã được giảng viên rà soát.

## 3. Việc cần ưu tiên

### P0 — Hoàn thiện bộ trạm mẫu

1. Giảng viên chuyên khoa rà soát mục tiêu, đề bài, trình tự, đáp án và giải thích của cả 13 trạm.
2. Chỉ chuyển trạng thái sang `published` sau khi có reviewer và ngày duyệt. Dùng `REQUIRE_PUBLISHED=1` khi đưa bản đã duyệt cho người học.
3. Thử luồng trên máy tính và thiết bị cảm ứng; xác nhận rằng thao tác có thể làm bằng bàn phím và trạng thái đã chọn dễ nhận ra.
4. Giữ nhãn rõ rằng tương tác 2D luyện quy trình/nhận diện, không xác nhận kỹ năng thao tác tay.

### P1 — Rà soát trạm nhận diện trên ảnh

Engine `image-region` nhận ảnh theo `imageAssetId`, kích thước ảnh gốc và các polygon được khai báo bằng tọa độ pixel. Loader kiểm tra asset ảnh, id vùng, và tọa độ nằm trong kích thước đã khai báo. Màn hình hiện tên vùng sau khi người học hoàn thành lượt luyện.

Để chấp nhận hai trạm ảnh mới, đội nội dung cần:

1. Chọn một ECG hoặc phim X-quang có quyền sử dụng cho mục đích giáo dục; với dữ liệu lâm sàng, dùng tệp đã khử định danh.
2. Đặt ảnh dưới `stations/{id}/assets/` và thêm metadata vào `stations/{id}/assets.json`.
3. Vẽ polygon trên ảnh gốc; ghi rõ độ rộng và chiều cao pixel trong interaction spec.
4. Viết đề bài, đáp án và phần giải thích; nhờ giảng viên chuyên khoa duyệt trước khi xuất bản.

Các trạm dựa trên PPTX vẫn là bản nháp. Chỉ giảng viên có thể xác nhận chúng phù hợp checklist và thuật ngữ của học phần.

### P1 — Phiên bản hóa tiến độ

Progress hiện gắn state với `stationId`. Khi sửa cấu trúc interaction, state cũ có thể không còn phù hợp. Trước khi nội dung thay đổi thường xuyên, thêm `contentVersion` cho trạm và lưu version cùng attempt; chỉ khôi phục state khi version khớp.

Giữ localStorage trong prototype chạy trên một thiết bị. Chuyển sang API/database khi cần đồng bộ sinh viên giữa thiết bị, xem kết quả tập trung, hoặc nhiều giảng viên biên tập cùng lúc.

### P2 — Hoàn thiện công cụ biên tập

Trang quản trị sửa được metadata, checklist, cấu hình visual/logic, đáp án và workflow; JSON được kiểm tra theo schema trước khi lưu. Bước tiếp theo là thêm lịch sử phiên bản và luồng nhập microprogram ZIP vào bank có bước giảng viên rà soát.

## 4. Hướng nội dung theo phân môn

| Phân môn | Nội dung đã có | Kiểu tương tác nên bổ sung |
|---|---|---|
| Tim mạch | Đặt điện cực, trình tự khám tim, nghe và đếm nhịp | Chọn vùng trên ECG; chọn vị trí nghe và ghép với audio đã duyệt |
| Hô hấp | Nghe phổi theo vị trí, dùng bình hít, chuẩn bị dụng cụ oxy | Chọn vùng trên X-quang ngực; nghe và phân loại audio phổi |
| Chấn thương chỉnh hình | Khám đoạn xa, trình tự khám gối, cố định chi | Chọn vùng trên phim cổ tay/cổ chân; so sánh hình ảnh có chú giải |

Đây là hướng thiết kế nội dung, không phải đáp án chuyên môn. Giảng viên cần duyệt các hình, mô tả và đáp án theo chương trình của trường.

## 5. Asset và giấy phép

- Bộ slide SMART nguồn đầy đủ nằm trong `assets/` và không được đưa hết vào git. Các PPTX được gắn vào 5 trạm đã được sao vào `stations/{id}/assets/`; mỗi folder giữ cả media, metadata nguồn và cấu hình.
- Chọn từng hình cần dùng, ghi nguồn, tác giả, giấy phép, ghi công và trạng thái review trong `stations/{id}/assets.json`.
- Các SVG trong `public/scenes/` là sơ đồ minh họa nội bộ; không mô tả chúng như ảnh lâm sàng.
- Không nhận SVG tùy ý từ người dùng vào player hiện tại. Scene được chèn inline qua `dangerouslySetInnerHTML`; bộ lọc regex chỉ phù hợp với các SVG nội bộ đã kiểm soát, chưa thay thế bộ làm sạch SVG chuyên dụng.

### Tham khảo atlas giải phẫu

- [Human Atlas](https://human-atlas.co/) phù hợp để tra cứu cấu trúc theo hệ cơ quan, tìm kiếm và cô lập cấu trúc. Mô hình tham chiếu là nam trưởng thành từ BodyParts3D, dữ liệu được ghi nhận CC BY 4.0; cần giữ ghi công và không xem là đại diện cho mọi cơ thể hoặc biến thể giải phẫu.
- [Human Reference Atlas Portal](https://cns-iu.github.io/hra-portal-mvp0/) là cổng khám phá dữ liệu HRA, liên kết tới hình FTU SVG/PNG và mô hình cơ quan GLB. HRA hướng tới tra cứu và nghiên cứu; kiểm tra giấy phép của từng digital object trước khi sao chép asset.
- [Repo ashemag/human-atlas](https://github.com/ashemag/human-atlas) hữu ích để tham khảo cách tổ chức viewer 3D: chọn cấu trúc, bật/tắt hệ cơ quan, tìm kiếm và cô lập đối tượng. Mã ứng dụng MIT; dữ liệu giải phẫu có giấy phép CC BY 4.0 riêng.

Với mục tiêu hiện tại, dùng ba nguồn này để tra cứu giải phẫu, thiết kế luồng khám phá và chọn hình cần thiết cho scene 2D. Không nhúng viewer từ xa hay tải toàn bộ mô hình vào từng trạm: prototype cần chạy offline, còn mỗi asset phát hành phải được tải về, ghi công và duyệt riêng.

Quy trình trích chọn concept, giấy phép, dựng asset 2D và tạo trạm thử được mô tả trong [`.docs/04-ke-hoach-khai-thac-atlas.md`](./04-ke-hoach-khai-thac-atlas.md).

## 6. Điều kiện sẵn sàng cho pilot

- Mỗi trạm trong pilot có reviewer chuyên môn, ngày duyệt và trạng thái `published`.
- Mỗi asset có nguồn và giấy phép rõ ràng; asset ảnh/video được hiển thị đúng loại.
- Người học hiểu yêu cầu, thao tác được và chỉ thấy đáp án sau khi hoàn thành lượt luyện.
- Lưu ý và phản hồi không tuyên bố app đánh giá được kỹ năng thực hành bằng tay.
- Nội dung pilot có đại diện cả ba phân môn và được giảng viên/người học góp ý trước khi mở rộng số lượng trạm.
