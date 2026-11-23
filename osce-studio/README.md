# trạm học · Prototype luyện trạm OSCE 2D

Prototype chạy offline trong lab cho sinh viên y khoa luyện các bước của trạm OSCE qua bốn kiểu tương tác dùng chung một engine:

- `hotspot-sequence` — chạm các vị trí trên sơ đồ theo trình tự.
- `sequence` — kéo-thả hoặc dùng mũi tên để sắp xếp các bước.
- `audio-count` — nghe một đoạn audio rồi đếm số chu kỳ.
- `image-region` — chọn một hoặc nhiều vùng polygon trên ảnh; đáp án và tên vùng chỉ hiện sau khi hoàn thành lượt luyện.

Đây không phải hệ thống thi: app không tính điểm đạt/không đạt, tiến độ học được lưu trên thiết bị và không thay thế đánh giá của giảng viên. Trang **Quản lý trạm** quản lý bank trạm đang có và tạo thêm gói microprogram ZIP; khi dùng AI, tài liệu được gửi tới OpenAI để phân tích.

## Chạy trong lab (offline)

Yêu cầu Node.js 20.9 trở lên. Thư viện luyện tập không phụ thuộc dịch vụ ngoài, CDN hay Google Fonts; trang AI microprogram cần OpenAI API. Font và scene SVG đều nằm trong `public/`.

Lần đầu, khi còn mạng để cài dependency:

```sh
npm ci
npm run build
```

Sau đó trong lab chỉ cần chạy:

```sh
npm start
```

Mở <http://localhost:3000>. Mặc định server không tải gì từ Internet.

### Chế độ chỉ hiện nội dung đã xuất bản

Prototype mặc định hiện cả trạm `draft` kèm nhãn cảnh báo. Khi muốn chỉ cho sinh viên thấy trạm `published`:

```sh
REQUIRE_PUBLISHED=1 npm start
```

PowerShell:

```powershell
$env:REQUIRE_PUBLISHED="1"; npm start
```

Biến này được đọc lúc chạy, không cần build lại. Với dữ liệu hiện tại (13 trạm đều là bản nháp), chế độ này sẽ hiện kho trống và chặn URL trạm trực tiếp cho tới khi có trạm được duyệt/xuất bản.

### Phát triển

```sh
npm run dev:all    # chạy Next.js frontend + server, http://127.0.0.1:3000
npm run typecheck
npm run content:check
```

Trong repo hiện tại frontend và backend chưa tách thành hai service: một tiến trình Next.js phục vụ giao diện và xử lý server-side. Đổi địa chỉ hoặc cổng bằng `HOST` và `PORT`, ví dụ `HOST=0.0.0.0 PORT=3001 npm run dev:all`.

`npm run build` tự chạy `content:check` trước khi build.

## Cấu trúc

```text
app/
  layout.tsx                 Shell, font, metadata, skip link
  page.tsx                   Thư viện trạm + lọc theo phân môn
  stations/[stationId]/      Trang luyện một trạm
  review/                    Tiến độ lưu trên thiết bị
  microprograms/             Tạo và quản lý gói microprogram
  api/                       OpenAI, metadata, ZIP download, tài liệu PPTX nguồn
  globals.css                CSS + @font-face self-host
src/
  content/schema.ts          Zod schema (strict) cho trạm, scene, asset
  content/load.ts            Đọc JSON lúc chạy, validate chéo scene, polygon ảnh và asset
  engine/types.ts            Hợp đồng InteractionModule
  engine/registry.ts         Đăng ký các kiểu tương tác
  engine/interactions/       Một file cho mỗi kiểu tương tác
  components/                Shell, thư viện, player, scene, review
  lib/progress.ts            localStorage v4 + migrate từ v3
  lib/microprograms.ts       Tạo ZIP portable và lưu gói vào storage
data/
  scenes.json                Manifest scene dùng chung: id, viewBox, file, credit
stations/
  index.json                 Danh mục và phiên bản của ngân hàng trạm
  {station-id}/
    manifest.json            Định dạng package và mã trạm
    config.json              Mô tả, tình huống, visual, đáp án, workflow
    logic.json               Cấu hình interaction khai báo theo schema
    assets.json              Metadata tài nguyên và ghi công riêng
    assets/                  Ảnh/audio/video của đúng trạm đó
templates/station/           Package mẫu được dùng bởi lệnh tạo trạm
public/
  scenes/*.svg               Scene SVG đã tách khỏi code
  fonts/                     DM Sans + Manrope self-host
scripts/
  check-content.ts           Validate nội dung + kiểm tra tệp tồn tại
  create-station.ts          Tạo package mới từ templates/station
  generate_demo_audio.py     Tạo lại audio tim tổng hợp (tuỳ chọn)
```

## Thêm hoặc sửa một trạm

1. Tạo package theo template: `npm run station:create -- --id cardio-new-station --code TM-05 --discipline tim-mach --title "Tên trạm"`.
2. Chỉnh `stations/{id}/config.json`, `logic.json`, `assets.json`; đặt tệp riêng trong `stations/{id}/assets/`. URL media dùng dạng `/api/station-assets/{id}/{filename}`.
3. Đặt SVG dùng chung trong `public/scenes/` và khai báo vào `data/scenes.json`. Toạ độ `visual.points` / `visual.sequenceAnchors` dùng hệ `viewBox`; với `image-region`, đặt `visual.scene` là `null` và khai báo polygon trong `logic.json`.
4. Giữ `logic.json` là JSON khai báo, dùng một `interaction.type` đã có trong engine. Không thêm JavaScript thực thi vào package.
5. Chạy `npm run content:check` để kiểm tra schema, asset, kích thước file và tham chiếu scene.

Không cần sửa component hay engine khi thêm trạm dùng kiểu tương tác đã có. Ví dụ cấu hình `image-region`:

```json
{
  "type": "image-region",
  "prompt": "Chọn vùng cần nhận diện theo yêu cầu của trạm.",
  "imageAssetId": "wrist-image",
  "imageWidth": 1600,
  "imageHeight": 1200,
  "regions": [
    { "id": "region-a", "label": "Vùng A", "vertices": [[120, 160], [520, 160], [520, 480], [120, 480]] },
    { "id": "region-b", "label": "Vùng B", "vertices": [[650, 160], [1050, 160], [1050, 480], [650, 480]] }
  ],
  "correctRegionIds": ["region-a"]
}
```

Toạ độ polygon tính từ góc trên bên trái của ảnh gốc. Tài nguyên ảnh cần được tham chiếu trong `config.json` và khai báo nguồn/giấy phép trong `assets.json` của cùng package. Muốn thêm kiểu tương tác mới: tạo một file trong `src/engine/interactions/`, khai báo schema trong `src/content/schema.ts`, rồi thêm một dòng vào `src/engine/registry.ts` và `src/engine/labels.ts`.

Nội dung trạm là dữ liệu thuần. Không có `eval`, `new Function` hay JavaScript thực thi từ JSON. Zod dùng `strictObject` nên field lạ sẽ bị từ chối; loader còn validate chéo scene, toạ độ, asset và thứ tự đáp án.

## Tạo và chia sẻ microprogram

Trong cùng trang **Quản lý trạm**, mục **Trạm trong thư viện** đọc từng folder package. Có thể tìm/lọc trạm, mở player để thử, sửa mô tả, checklist, visual/điểm chạm, logic interaction, đáp án và workflow. Các trường JSON được kiểm tra theo schema trước khi lưu. Thay đổi được ghi vào `stations/{id}/config.json` và `logic.json`; với container, folder `stations/` cần nằm trên volume có quyền ghi.

```text
GET /api/station-bank                         # danh sách và cấu hình trạm
PUT /api/station-bank/{id}                    # lưu config.json + logic.json đã validate
GET /api/station-assets/{id}/{filename}       # tải asset package, hỗ trợ byte range cho audio
```

Đây là API prototype chưa có xác thực tài khoản; chỉ mở trên môi trường nội bộ cho tới khi thêm phân quyền quản trị.

Phần **Các gói đã tạo** là kho ZIP riêng. Gói mới tạo chưa tự nhập vào bank trạm; có thể tải ZIP và dùng API chia sẻ bên dưới.

1. Sao chép `.env.example` sang `.env.local`, đặt `OPENAI_API_KEY` ở phía máy chủ. Không dùng biến `NEXT_PUBLIC_*` cho khóa API. Có thể đổi `OPENAI_MICROPROGRAM_MODEL` và `OPENAI_TRANSCRIBE_MODEL` nếu tài khoản dùng model khác.
2. Chạy app và mở **Quản lý trạm** trong sidebar (`/microprograms`). Nhập tên, mô tả, phân môn, văn bản; có thể kèm tối đa 5 file ảnh PNG/JPEG/WebP, audio phổ biến, TXT hoặc MD, tổng dung lượng 20 MB.
3. Nội dung và ảnh được gửi qua Responses API; audio được chép lời qua Audio Transcriptions API. Tệp gốc, bản chép lời, `microprogram.json`, `manifest.json`, player HTML và JavaScript runtime đều nằm trong ZIP. API key không rời server. AI chỉ tạo bài sắp xếp trình tự trong phiên bản đầu; nội dung luôn ở trạng thái nháp.
4. Gói ZIP nằm trong `storage/microprograms/`. Mount thư mục này trên persistent volume khi chạy container/server để không mất các gói sau khi deploy lại.

Các service khác có thể dùng HTTP API cùng host:

```text
GET /api/microprograms                    # metadata các gói
GET /api/microprograms/{id}/download      # tải ZIP
```

URL tải ở danh sách là link chia sẻ trực tiếp. Trong prototype, endpoint chưa yêu cầu đăng nhập hoặc API token; người có URL tải được gói. Chỉ expose API ra mạng phù hợp với cách bạn muốn chia sẻ. Khi chạy trong lab/container, mount `storage/microprograms` bền vững và đặt `HOST=0.0.0.0` nếu service khác cần truy cập qua mạng.

Gói ZIP dùng format `tram-hoc.microprogram.archive` phiên bản `1.0.0`. Service có thể đọc `manifest.json` để tìm file dữ liệu, logic, resource và entrypoint; mở `player/index.html` để chạy tương tác độc lập không cần cài dependency.

## Tài nguyên và giấy phép

- Mỗi tệp trong `stations/{id}/assets.json` phải có `sourceUrl`, `author`, `license`, `attribution`, `reviewStatus`. Media và PPTX được gắn vào trạm nằm trong `stations/{id}/assets/` và được phục vụ qua `/api/station-assets/`.
- Scene SVG ghi công trong `data/scenes.json` (`credit.author`, `credit.license`, `credit.note`). Các scene hiện tại là sơ đồ minh hoạ nội bộ, không phải phim chẩn đoán.
- Audio tim hiện tại là âm tổng hợp CC0 tạo cho prototype, không phải bản ghi lâm sàng.
- Bộ slide nguồn đầy đủ `assets/*.pptx` (~181 MB) bị loại khỏi git. Các deck được dùng trực tiếp trong 5 trạm đã được sao vào package tương ứng để tài nguyên đi cùng folder. Hai hình dùng trong tương tác được trích từ `SMART-Respiratory-system.pptx` slide 3 và `SMART-Bones.pptx` slide 4. Ghi công theo Servier Medical Art: “Image(s) provided by Servier Medical Art (https://smart.servier.com), licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)”; metadata trạm ghi file/slide nguồn.
- Trước khi dùng tài nguyên thật (ảnh X-quang, âm phổi/tim), kiểm tra giấy phép của từng tệp và ghi lại đầy đủ trong `stations/{id}/assets.json`.

## Tiến độ người học

Tiến độ lưu trong `localStorage` của trình duyệt với key `tramhoc-progress-v4`; dữ liệu cũ ở key `tramhoc-practice-v3` được migrate một lần. Xoá dữ liệu trình duyệt sẽ xoá tiến độ. Không có tài khoản, không có API ghi dữ liệu.

## Giới hạn của prototype

- Quản trị có thể sửa nội dung mô tả và trạng thái của các trạm trong bank; chưa có lịch sử phiên bản, khóa biên tập hoặc duyệt nhiều cấp. Microprogram ZIP vẫn chưa tự nhập vào thư viện.
- Kho microprogram hiện dùng filesystem. Khi triển khai nhiều instance cần dùng storage dùng chung/object storage thay adapter local.
- Chưa có phiên bản hoá nội dung hay phê duyệt nhiều cấp; trạng thái `workflow` hiện là metadata do người quản trị cập nhật.
- Chưa có xếp hạng, spaced repetition hay phân tích lỗi từng bước.
- Toàn bộ 13 trạm hiện là bản nháp. Giảng viên chuyên môn cần duyệt trình tự, tài nguyên và đáp án trước khi đặt `workflow.status` thành `published`.
