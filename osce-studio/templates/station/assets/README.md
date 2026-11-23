# Asset riêng của trạm

Đặt ảnh, audio hoặc video dùng trong trạm tại đây. Thêm metadata cho từng tệp vào `../assets.json` và dùng đường dẫn:

`/api/station-assets/{station-id}/{filename}`

Không đặt mã JavaScript thực thi trong folder asset. Logic tương tác được mô tả bằng JSON trong `../logic.json` và chỉ dùng module đã đăng ký trong player.
