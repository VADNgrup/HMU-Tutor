# Case-Based Discussion (CBD) - Bài thi lượng giá Thảo luận dựa trên ca bệnh

## Mô tả quy trình

### Tác nhân tham gia 
- Học viên - BSNT : Chuẩn bị, trình bày ca bệnh thực tế mà mình đã xử lý và tham gia thảo luận
- Người lượng giá : Điều phối buổi thảo luận, đặt câu hỏi gợi mở, đánh giá năng lực và đưa ra phản hồi mang tính xây dựng cho học viên

### Quy trình thực hiện CBD
Một quy trình CBD thường trải qua 4 bước

#### Bước 1: Chuẩn bị và lựa chọn ca bệnh
- Học viên chủ động chọn ra khoảng **3 đến 4 ca bệnh thực tế** từ quá trình thực hành lâm sàng của mình và viết tóm tắt ngắn gọn.
- Học viên gửi danh sách tóm tắt này kèm theo ghi chú về các năng lực cốt lõi mà các ca bệnh này thể hiện cho người lượng giá. 
- Người lượng giá sẽ **chọn ra 1 ca** từ danh sách đó để tiến hành thảo luận.
- Trước khi bắt đầu, người lượng giá nên trao đổi và thiết lập rõ ràng các kỳ vọng về tiêu chuẩn đánh giá với học viên

#### Bước 2: Thảo luận
- Học viên trình bày tóm tắt ngắn gọn ca lâm sàng đã chọn.
- Người lượng giá sẽ **không đưa ra phản hồi hay nhận xét ngay trong lúc phỏng vấn**.
- Người lượng giá đặt câu hỏi chất vấn để khai thác sâu vào lý luận lâm sàng và những gì học viên **thực tế đã làm** trong ca bệnh đó.

#### Bước 3: Phản hồi và lên kế hoạch hành động
- Người lượng giá đưa ra các phản hồi mang tính hệ thống, xây dựng nhằm chỉ ra những điểm làm tốt và những điểm cần cải thiện.
- Cả hai cùng thảo luận về các phần còn chưa chắc chắn trong ca bệnh và thống nhất một **Kế hoạch hành động** cụ thể cho các mục tiêu học tập tương lai.

#### Bước 4: Ghi chép hồ sơ và Tự suy ngẫm
- Người lượng giá hoàn thiện biểu mẫu đánh giá CBD dựa trên các tiêu chí năng lực.
- Học viên viết bài tự suy ngẫm về những bài học rút ra từ ca bệnh cũng như từ buổi thảo luận, sau đó lưu toàn bộ hồ sơ này vào danh mục năng lực cá nhân.

## State transition diagram 

```mermaid
stateDiagram-v2
    [*] --> ChuanBi : Mở phiên CBD mới

    state "Chuẩn bị và chọn ca" as ChuanBi {
        [*] --> ChoNopCa
        ChoNopCa : Chờ nộp ca đã tham gia
        ChoNopCa --> DangChonCa : Ghi nhận toàn bộ ca
        DangChonCa : Đang chọn ca
        DangChonCa --> [*] : Chọn xong 1 ca
    }

    ChuanBi --> PhongVan : Mở phiên phỏng vấn

    state "Phỏng vấn tổng kết" as PhongVan {
        [*] --> TrinhBay
        TrinhBay : Đang trình bày ca
        TrinhBay --> HoiKhaiThac : Trình bày xong
        HoiKhaiThac : Đang hỏi khai thác
        HoiKhaiThac --> TraLoi : Hỏi xong
        TraLoi : Đang trả lời
        TraLoi --> ChamAn : Nhận trả lời
        ChamAn : Chấm ẩn
        ChamAn --> HoiKhaiThac : Còn thời gian và chưa đủ bằng chứng
        ChamAn --> [*] : Đủ bằng chứng / Hết thời gian
    }

    PhongVan --> PhanHoi : Mở phiên phản hồi

    state "Phản hồi & Kế hoạch hành động" as PhanHoi {
        [*] --> ChoSinhPhanHoi
        ChoSinhPhanHoi : Chờ sinh phản hồi nhận xét
        ChoSinhPhanHoi --> ChoThaoLuanKH : Hoàn thành phản hồi
        ChoThaoLuanKH : Chờ thảo luận Kế hoạch
        ChoThaoLuanKH --> ChoThaoLuanKH : Chưa hoàn thành KH
        ChoThaoLuanKH --> [*] : Hoàn thành KH
    }

    PhanHoi --> KetQua : Hoàn thiện tương tác

    state "Kết quả & tự suy ngẫm" as KetQua {
        [*] --> ChoFormCBD
        ChoFormCBD : Chờ hoàn thiện form CBD
        ChoFormCBD --> ChoBaiTSN : Xong form
        ChoBaiTSN : Chờ hoàn thiện bài Tự suy ngẫm
        ChoBaiTSN --> [*] : Nộp Tự suy ngẫm
    }

    KetQua --> LuuHoSo : Hoàn thiện Tự suy ngẫm
    LuuHoSo : Đang lưu hồ sơ cá nhân
    LuuHoSo --> [*] : Lưu xong
```


## References

- https://www.youtube.com/watch?v=8LtC5AqnV9M
- https://www.youtube.com/watch?v=GzLYESkskZw
- https://www.youtube.com/watch?v=14b8yZy-6Zo
- https://www.youtube.com/watch?v=WSLXrDhM1A0
- https://www.youtube.com/watch?v=b6sa4zVut8s