# Direct Observation of Procedural Skills (DOPS) - Bài thi lượng giá kỹ năng lâm sàng áp dụng với các thủ thuật/ tiểu phẫu thuật/ phẫu thuật.

## Mô tả quy trình

### Tác nhân tham gia 
- Học viên - BSNT : Chuẩn bị, giải thích cho bệnh nhân và tiến hành toàn bộ các bước của thủ thuật theo quy trình chuẩn.
- Người lượng giá : Quan sát toàn bộ quá trình học viên thao tác, không can thiệp (trừ khi có rủi ro về an toàn), sau đó cung cấp phản hồi tức thì và hoàn thành biểu mẫu đánh giá.
- Bệnh nhân hoặc Người mô phỏng : Được học viên thông báo, giải thích về thủ thuật, xin chấp thuận đồng thuận và phối hợp trong suốt quy trình.


### Quy trình thực hiện DOPS
Một quy trình DOPS thường trải qua 4 bước

#### Bước 1: Chuẩn bị và thiết lập kỳ vọng
- **Thiết lập chuẩn kỳ vọng:** Người lượng giá phải trao đổi trước với học viên về tiêu chuẩn đánh giá được áp dụng.
- **Chuẩn bị bệnh nhân và phương tiện:** Học viên chào hỏi, thông báo sự có mặt của người lượng giá, kiểm tra tiền sử, giải thích rõ về thủ thuật/rủi ro, lấy giấy chấp thuận có thông tin và kiểm tra đầy đủ máy móc, trang thiết bị cấp cứu/thủ thuật.

#### Bước 2: Thực hiện thủ thuật
- Người lượng giá đứng cạnh và **trực tiếp quan sát** học viên thực hiện từng bước mà không làm gián đoạn.
- Học viên tuân thủ nghiêm ngặt các quy trình vô khuẩn, chuẩn bị tư thế bệnh nhân, thao tác kỹ thuật, kiểm tra theo dõi chỉ số sinh tồn và giao tiếp liên tục nhằm đảm bảo sự an tâm, thoải mái cho người bệnh.

#### Bước 3: Phản hồi định hình tức thì và Lập kế hoạch hành động
- **Tự nhận xét của học viên:** Người lượng giá bắt đầu bằng việc mời học viên tự nhận xét về phần thực hiện của mình: những gì đã làm tốt và những điểm cảm thấy bản thân còn thiếu sót hoặc có thể cải thiện.
- **Phản hồi của người lượng giá:** Người lượng giá ghi nhận các điểm mạnh và chỉ ra các chi tiết kỹ thuật cần khắc phục. Nếu thủ thuật chưa thành công, cả hai thảo luận về các chiến lược thay thế để đảm bảo thành công ở lần sau.
- **Kế hoạch hành động:** Thống nhất các mục tiêu học tập cụ thể tiếp theo để cải thiện kỹ năng.

#### Bước 4: Ghi chép hồ sơ và Lưu trữ minh chứng
- Người lượng giá hoàn thiện biểu mẫu đánh giá DOPS dựa trên các tiêu chí năng lực.
- Học viên viết bài tự suy ngẫm về trải nghiệm thực hành và sau đó lưu toàn bộ hồ sơ này vào danh mục năng lực cá nhân.

## State transition diagram 

```mermaid
stateDiagram-v2
    [*] --> ChuanBi : Mở phiên DOPS mới

    state "Chuẩn bị và thiết lập kỳ vọng" as ChuanBi {
        [*] --> ThietLap
        state "Thiết lập chuẩn kỳ vọng" as ThietLap
        state "Giới thiệu tương tác bệnh nhân" as GioiThieu
        state "Chuẩn bị trang thiết bị" as ThietBi
        ThietLap --> GioiThieu : Ghi nhận chuẩn kỳ vọng
        GioiThieu --> ThietBi : Hoàn thành giới thiệu
        ThietBi --> [*] : Hoàn thành chuẩn bị
    }

    ChuanBi --> ThuThuat : Mở phiên quan sát

    state "Thực hiện thủ thuật" as ThuThuat {
        [*] --> DangThucHien
        state "Đang thực hiện thủ thuật" as DangThucHien
        state "Chấm ẩn" as ChamAn
        DangThucHien --> ChamAn : Thực hiện xong thủ thuật
        ChamAn --> [*] : Hoàn thành chấm
    }

    ThuThuat --> PhanHoi : Mở phiên phản hồi

    state "Phản hồi & kế hoạch hành động" as PhanHoi {
        [*] --> ChoTuNhanXet
        state "Chờ hoàn thành tự nhận xét" as ChoTuNhanXet
        state "Chờ sinh phản hồi nhận xét" as ChoSinhPhanHoi
        state "Chờ thảo luận Kế hoạch" as ChoThaoLuanKH
        ChoTuNhanXet --> ChoSinhPhanHoi : Hoàn thành tự nhận xét
        ChoSinhPhanHoi --> ChoThaoLuanKH : Hoàn thành phản hồi
        ChoThaoLuanKH --> ChoThaoLuanKH : Chưa hoàn thành KH
        ChoThaoLuanKH --> [*] : Hoàn thành KH
    }

    PhanHoi --> KetQua : Hoàn thiện tương tác

    state "Kết quả & tự suy ngẫm" as KetQua {
        [*] --> ChoForm
        state "Chờ hoàn thiện form DOPS" as ChoForm
        state "Chờ hoàn thiện bài Tự suy ngẫm" as ChoTuSuyNgam
        ChoForm --> ChoTuSuyNgam : Xong form
        ChoTuSuyNgam --> [*] : Nộp Tự suy ngẫm
    }

    KetQua --> DangLuu : Hoàn thiện Tự suy ngẫm
    state "Đăng lưu hồ sơ cá nhân" as DangLuu
    DangLuu --> [*] : Lưu xong
```

## References

- https://www.youtube.com/watch?v=jufTIsJHqPI
- https://www.youtube.com/watch?v=l6YVbhQdAfI
- https://www.youtube.com/watch?v=x96UIlOKAMU
- https://www.youtube.com/watch?v=HhC-OXBBSh0
