# Mini-Clinical Evaluation (Mini-CEX) - Bài thi lượng giá lâm sàng thu nhỏ

## Mô tả quy trình

### Tác nhân tham gia 
- Học viên - BSNT : Tiến hành tương tác lâm sàng (hỏi bệnh, khám bệnh, tư vấn, xử trí vấn đề).
- Người lượng giá : quan sát người học trong suốt quá trình tương tác mà không ngắt lời, sau đó đánh giá, đưa ra nhận xét phản hồi và cùng người học lập kế hoạch hành động.
- Người bệnh : Bệnh nhân thực tế tại các bối cảnh điều trị nội trú, ngoại trú, phòng cấp cứu, nhà thuốc hoặc cơ sở chăm sóc ban đầu. Bệnh nhân được chọn thường là ca bệnh mới đối với người học hoặc bệnh nhân có phác đồ điều trị mới / thay đổi diễn biến lâm sàng.

### Quy trình thực hiện Mini-Cex
Một quy tình Mini-CEX thường trải qua 5 bước

#### Bước 1: Chuẩn bị và thiết lập kì vọng
- Người lượng giá và học viên thống nhất trước về mục tiêu của buổi đánh giá và mức kỳ vọng.
- Chọn ca bệnh phù hợp với thực tế hàng ngày; học viên không được chuẩn bị trước nội dung ca bệnh để đảm bảo tính xác thực.
- Giới thiệu, giải thích và nhận được sự đồng thuận của người bệnh.

#### Bước 2: Quan sát trực tiếp cuộc gặp lâm sàng
- Học viên tiến hành nhiệm vụ lâm sàng theo yêu cầu: giao tiếp chào hỏi, khai thác bệnh sử có định hướng, thăm khám thực thể, tư vấn thuốc hoặc rà soát sử dụng thuốc.
- Người lượng giá ngồi quan sát trực tiếp, ghi chép lại các hành vi, kỹ năng và thái độ của học viên mà không can thiệp (trừ khi có rủi ro về an toàn người bệnh).

#### Bước 3: Trình bày ca bệnh và biện luận lâm sàng
- Sau khi tiếp xúc người bệnh, học viên tóm tắt ngắn gọn các thông tin thu thập được, đưa ra danh sách chẩn đoán phân biệt hoặc kế hoạch can thiệp/điều trị tiếp theo cho người lượng giá.

#### Bước 4: Phản hồi xây dựng và lập kế hoạch hành động
- Học viên tự phản ánh, tự nhận xét xem mình đã làm tốt những điểm nào và còn thiếu sót điểm nào.
- Người lượng giá chia sẻ những điểm học viên đã làm tốt để tiếp tục phát huy, đồng thời chỉ ra các lỗi thiếu sót hoặc điểm cần cải thiện (về kỹ năng hỏi bệnh, thăm khám, dấu hiệu cảnh báo đỏ, kỹ năng giao tiếp...).
- Xây dựng kế hoạch hành động : Cả hai cùng thống nhất các biện pháp cụ thể để rèn luyện khắc phục thiếu sót và hẹn lịch đánh giá lại ở các ca tiếp theo.

#### Bước 5: Ghi chép hồ sơ và Lưu trữ minh chứng
- Người lượng giá hoàn thiện biểu mẫu đánh giá Mini-CEX dựa trên các tiêu chí năng lực.
- Học viên viết bài tự suy ngẫm về trải nghiệm thực hành và sau đó lưu toàn bộ hồ sơ này vào danh mục năng lực cá nhân.


## State transition diagram 

```mermaid
stateDiagram-v2
    [*] --> ChuanBi : Mở phiên Mini-CEX mới

    state "Chuẩn bị và thiết lập kỳ vọng" as ChuanBi {
        [*] --> ThietLap
        state "Thiết lập chuẩn kỳ vọng" as ThietLap
        state "Đang chuẩn bị chọn ca bệnh" as ChonCa
        ThietLap --> ChonCa : Ghi nhận chuẩn kỳ vọng
        ChonCa --> [*] : Chọn ca xong
    }

    ChuanBi --> GapLamSang : Mở phiên quan sát

    state "Thực hiện cuộc gặp lâm sàng" as GapLamSang {
        [*] --> DangThucHien
        state "Đang thực hiện nhiệm vụ lâm sàng" as DangThucHien
        state "Chấm ẩn" as ChamAn
        DangThucHien --> ChamAn : Thực hiện xong nhiệm vụ
        ChamAn --> [*] : Hoàn thành chấm
    }

    GapLamSang --> ChoTrinhBay : Hoàn thành quan sát
    state "Chờ trình bày và biện luận" as ChoTrinhBay
    ChoTrinhBay --> PhanHoi : Mở phiên phản hồi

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
        state "Chờ hoàn thiện form Mini-CEX" as ChoForm
        state "Chờ hoàn thiện bài Tự suy ngẫm" as ChoTuSuyNgam
        ChoForm --> ChoTuSuyNgam : Xong form
        ChoTuSuyNgam --> [*] : Nộp Tự suy ngẫm
    }

    KetQua --> DangLuu : Hoàn thiện Tự suy ngẫm
    state "Đăng lưu hồ sơ cá nhân" as DangLuu
    DangLuu --> [*] : Lưu xong
```

## References

- https://www.youtube.com/watch?v=6NfPY98anlE
- https://www.youtube.com/watch?v=-cpriwI6LQ0
- https://www.youtube.com/watch?v=GjSlMnZBlto
- https://www.youtube.com/watch?v=Mqmb-hfO3uo
- https://www.youtube.com/watch?v=R6oxjDdGdOI