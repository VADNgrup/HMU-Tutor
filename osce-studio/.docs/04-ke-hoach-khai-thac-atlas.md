# Kế hoạch khai thác Human Atlas và HRA để tạo trạm giải phẫu 2D/3D

## Mục tiêu

Tạo các trạm luyện nhận diện giải phẫu cho tim mạch, hô hấp và chấn thương chỉnh hình bằng asset 2D/3D chạy offline. Atlas cung cấp mô hình và danh pháp giải phẫu; giảng viên vẫn xác nhận mục tiêu, nội dung và đáp án. Không dùng atlas làm nguồn cho bệnh lý, đọc phim chẩn đoán hoặc quy trình lâm sàng.

## 1. Vai trò của từng nguồn

| Nguồn | Lấy thông tin/dữ liệu gì | Dùng vào hệ thống |
|---|---|---|
| [Human Atlas](https://human-atlas.co/) | Tra cứu cấu trúc theo hệ cơ quan, vị trí tương đối, tên gọi và cách cô lập lớp giải phẫu | Tham khảo để chọn vùng và thiết kế kịch bản khám phá; xác định dữ liệu gốc trước khi lấy asset |
| [ashemag/human-atlas](https://github.com/ashemag/human-atlas) | Geometry BodyParts3D 4.0 đã đóng gói, manifest cấu trúc/concept và pipeline chuyển đổi | Chọn mesh theo hệ, đóng gói GLB và lưu ảnh chiếu 2D để dựng trạm |
| [Human Reference Atlas Portal](https://cns-iu.github.io/hra-portal-mvp0/) | Khám phá digital objects, hình minh họa FTU và mô hình cơ quan | Tải object 2D/3D sau khi kiểm tra license; lưu persistent ID/version |
| [HRA 3D Reference Library](https://humanatlas.io/3d-reference-library) | Mô hình cơ quan GLB và metadata tham chiếu | Nguồn GLB bổ sung khi BodyParts3D không phù hợp; lưu bản cục bộ và attribution |

### Phân biệt giấy phép

- Dữ liệu BodyParts3D có giấy phép CC BY 4.0. Ghi công theo DBCLS: “BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International”, kèm liên kết license và ghi rõ thay đổi khi tạo ảnh dẫn xuất. [Điều khoản BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- Repo Human Atlas nêu mã ứng dụng MIT, còn dữ liệu giải phẫu có giấy phép riêng. Chỉ cần MIT attribution khi sao chép mã; nếu dùng dữ liệu mesh thì vẫn phải ghi công BodyParts3D theo CC BY 4.0. [ATTRIBUTION.md](https://github.com/ashemag/human-atlas/blob/main/public/ATTRIBUTION.md)
- HRA 3D Reference Library ghi các 3D reference objects là CC BY 4.0. Với object tải qua Portal, kiểm tra trang object, tác giả, phiên bản và license cụ thể; không suy diễn license của một object sang mọi nội dung trong HRA.
- Human Atlas hiện dùng cơ thể tham chiếu nam trưởng thành; không đại diện mọi biến thể giải phẫu và được mô tả là tài liệu giáo dục, không phải công cụ lâm sàng.

## 2. Pipeline dữ liệu đề xuất

### Bước A — Chốt mục tiêu học trước khi tải dữ liệu

Với từng trạm, viết một mục tiêu có thể kiểm tra được, ví dụ “chọn đúng cấu trúc trên ảnh giải phẫu”. Sau đó mới chọn model/mesh và hình chiếu phù hợp. Không tải toàn bộ repository vào `public/`.

### Bước B — Tạo danh mục nguồn

Cho mỗi cấu trúc dự kiến dùng, ghi lại:

- tên hiển thị tiếng Anh và tiếng Việt đã được giảng viên xác nhận;
- source dataset, phiên bản, URL cụ thể và ID concept/mesh hoặc HRA digital object;
- tác giả/đơn vị, license, attribution nguyên văn;
- ngày lấy, SHA-256 của file nguồn, kích thước và định dạng;
- thao tác dẫn xuất: chọn cấu trúc, góc nhìn, crop, đổi màu, thêm nhãn hoặc polygon.

`stations/{id}/assets.json` lưu URL, tác giả, license và attribution theo từng trạm. Trước khi nhập nhiều atlas asset, mở rộng schema để lưu `sourceObjectId`, `datasetVersion`, `sha256` và `modificationNote`; lưu nguồn và attribution ngay cạnh asset, không chỉ trong tài liệu dự án.

### Bước C — Tải chọn lọc và giữ nguồn gốc

1. Dùng viewer để tìm cấu trúc và kiểm tra tên/hierarchy.
2. Từ GitHub repo hoặc nguồn dataset chính thức, xác định mesh ID tương ứng trong manifest/concept table.
3. Tải riêng dữ liệu cần thiết vào thư mục làm việc ngoài `public/`; giữ nguyên file nguồn và attribution.
4. Với HRA, lấy file từ trang digital object cụ thể và lưu persistent ID/version.
5. Không đưa nguyên geometry của viewer hoặc bộ OBJ lớn vào runtime chỉ để tạo vài trạm. Bộ BodyParts3D chính thức có cả bảng ID, IS-A, PART-OF và inclusion relationships; dùng bảng nhỏ để chọn concept trước khi tải geometry. [Danh mục tải BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html)

### Bước D — Tạo asset 2D/3D offline

- Tạo hình chiếu trước/sau hoặc góc phù hợp từ những mesh đã chọn; xuất PNG/WebP hoặc SVG nội bộ.
- Lưu GLB tự chứa cho tương tác 3D; giữ source mesh ID/concept ID và attribution trong metadata package.
- Giữ hình dẫn xuất đơn giản, tương phản cao, ít nhãn trong lúc làm bài. Đưa tên cấu trúc vào feedback sau khi hoàn tất.
- Có thể dựng hình bằng SVG nội bộ khi chỉ cần vùng phẳng; ghi rõ đây là sơ đồ dẫn xuất/giản lược.
- Đặt bản dùng runtime dưới `public/assets/anatomy/`. Không gọi GitHub/HRA API từ trình duyệt khi chạy trạm.
- Lưu manifest nguồn, cấu hình render và attribution để có thể dựng lại asset sau này.

### Bước E — Cấu hình interaction

`image-region` hỗ trợ ảnh raster và polygon theo tọa độ pixel. Với GLB, dùng `hotspot-sequence` hoặc `sequence`; marker và anchor lưu `position3D` theo tọa độ model. Cấu hình vùng/điểm bằng ID ổn định, không dùng thứ tự mảng làm đáp án ngầm.

Mỗi trạm cần một asset ảnh trong `config.json` và `logic.json`, metadata đầy đủ trong package `assets.json`, `visual.scene: null`, `imageWidth`/`imageHeight` đúng ảnh gốc, polygon nằm trong ảnh và `correctRegionIds` đã được kiểm tra.

## 3. Ba trạm thử nghiệm đề xuất

| Phân môn | Trạm thử | Nguồn atlas có thể đóng góp | Tương tác |
|---|---|---|---|
| Tim mạch | Định vị cấu trúc tim trên hình chiếu 2D | BodyParts3D heart mesh hoặc HRA heart object; chọn concept sau khi kiểm tra manifest | `image-region` |
| Hô hấp | Nhận diện cấu trúc đường thở và phổi | BodyParts3D respiratory meshes; xác nhận mesh có tách riêng đúng concept trước khi vẽ vùng | `image-region` |
| Chấn thương chỉnh hình | Nhận diện xương/mốc giải phẫu quanh một khớp | BodyParts3D bone meshes; chọn khớp theo mức độ đầy đủ của mesh và mục tiêu môn học | `image-region` hoặc `hotspot-sequence` |

Đây là candidate, chưa phải đáp án chuyên môn. Giảng viên chọn cấu trúc thực sự có trong model, xác nhận thuật ngữ, góc nhìn và yêu cầu học tập. Atlas giải phẫu khỏe mạnh không cung cấp phim gãy xương, ECG, âm tim/phổi hay thứ tự khám OSCE; các nội dung đó cần nguồn khác và phê duyệt riêng.

## 4. Lộ trình thực hiện và cổng duyệt

### Mốc 1 — Kiểm kê nguồn và concept

**Đầu ra:** bảng 3–5 concept cho mỗi phân môn, mỗi concept có source ID và license; chọn một trạm nhỏ nhất để thử pipeline. Bank prototype hiện có 13 trạm, trong đó các trạm mới đều ở trạng thái nháp; giữ chúng ở nháp cho tới khi giảng viên rà soát.

### Mốc 2 — Proof of concept một asset

**Đầu ra:** một hình 2D dẫn xuất, attribution đầy đủ, 3–6 polygon và một station JSON nháp dùng `image-region`. Ưu tiên cấu trúc xương/khớp có mesh tách biệt rõ để kiểm tra pipeline; không gán kết luận bệnh lý.

### Mốc 3 — Rà soát chuyên môn và kỹ thuật

Giảng viên xác nhận tên, vùng, mục tiêu và feedback. Đội phát triển xác nhận asset chạy offline, polygon khớp ảnh, thao tác được bằng chuột/cảm ứng/bàn phím, phần đáp án chỉ xuất hiện sau thao tác và attribution hiển thị đúng.

### Mốc 4 — Mở rộng có kiểm soát

Sau khi proof of concept được duyệt, tạo thêm một candidate cho mỗi phân môn bằng `npm run station:create`; thêm folder ID vào `stations/index.json` được CLI thực hiện. Chuyển `workflow.status` sang `published` sau khi có reviewer và ngày duyệt.

## 5. Điều kiện chấp nhận asset/trạm

- Tải về và chạy offline; không phụ thuộc nguồn remote.
- Có source object ID, version, license, attribution và ghi chú chỉnh sửa.
- Ảnh 2D không làm sai quan hệ không gian cốt yếu; giảng viên xác nhận nhãn và vùng đáp án.
- Polygon đúng kích thước ảnh gốc và hoạt động trên các tỉ lệ màn hình chính.
- Không mô tả anatomy atlas như dữ liệu bệnh lý hoặc bằng chứng năng lực khám thực hành.
- Tệp nguồn lớn được giữ ngoài runtime; chỉ commit asset đã chọn và đủ metadata.

## Đã tích hợp vào Studio · 23-11-2026

Đã tạo pipeline từ checkout `ashemag/human-atlas` sang ảnh PNG và GLB dùng được trong Studio. Toàn bộ 2.234 mesh BodyParts3D 4.0 được đóng gói thành 15 GLB theo hệ cơ quan; project cũng giữ `atlas.json`, 15 chunk geometry nén và `ATTRIBUTION.md` gốc trong `data/sources/human-atlas/bodyparts3d-4.0/`. Bốn GLB chọn lọc trước đó vẫn có để dựng trạm tim, đường thở, bộ xương và gối nhanh hơn.

Mục historical trong ATTRIBUTION.md liệt kê thêm mô hình nữ HRA/HuBMAP v1.5. Project đã tải GLB gốc, nén không mất dữ liệu còn khoảng 93,4 MiB (98 MB) bằng Brotli và đưa vào thư viện riêng; attribution ghi rõ nguồn DOI, tác giả, CC BY 4.0 và trạng thái historical. Đây không phải một phần của bản Human Atlas hiện hành.

Trong trang quản lý, tab **Thư viện tài nguyên** quản lý catalog dùng chung: thêm file, sửa metadata, phân nhóm và xóa khỏi catalog. Trong Studio trạm, mở **Thư viện** để sao chép một asset vào package hiện hành. Package trạm giữ file độc lập và metadata ghi công riêng.

Với GLB, `visual.points[].position3D` và `visual.sequenceAnchors[].position3D` lưu tọa độ `[x,y,z]` trên model. Chọn một marker hoặc bước trong Studio, xoay model đến góc phù hợp, rồi chạm bề mặt để lưu tọa độ. Player hiển thị marker trên cùng vị trí khi người học xoay/phóng to model.

Dựng lại bộ BodyParts3D bằng `npm run studio-assets:human-atlas -- /path/to/human-atlas`, rồi chạy `npm run studio-assets:build` để làm mới catalog. Ghi chú nguồn và giấy phép tại `.docs/studio-assets.md`.
