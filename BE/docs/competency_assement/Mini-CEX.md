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
    [*] --> ThucHienThuThuat : Tạo phiên Mini-CEX

    state "Thực hiện thủ thuật" as ThucHienThuThuat {
        [*] --> ThietLapChuanKyVong
        state "Thiết lập<br/>chuẩn kỳ vọng" as ThietLapChuanKyVong

        ThietLapChuanKyVong --> ThietLapChuanKyVong2 : Ghi nhận chuẩn kỳ vọng
        state "Thiết lập<br/>chuẩn kỳ vọng" as ThietLapChuanKyVong2
    }

    ThucHienThuThuat --> CuocGapLamSang : Bắt đầu phiên

    state "Thực hiện cuộc gặp lâm sàng" as CuocGapLamSang {
        [*] --> DangKhamBenh
        state "Đang khám bệnh" as DangKhamBenh
        DangKhamBenh --> DangKhamBenh : Hỏi bệnh / Khám thực thể / Yêu cầu cận lâm sàng
    }

    CuocGapLamSang --> TrinhBayBienLuan : Kết thúc cuộc gặp

    state "Trình bày, biện luận" as TrinhBayBienLuan {
        [*] --> ChoTrinhBayCaBenh
        state "Chờ trình bày<br/>ca bệnh" as ChoTrinhBayCaBenh
    }

    TrinhBayBienLuan --> ChamDiemTuc : Nộp trình bày

    state "Chờ chấm kiến thức<br/>lâm sàng (chấm ẩn)" as ChamDiemTuc

    ChamDiemTuc --> PhanHoiKeHoach : Hoàn thành chấm ẩn

    state "Phản hồi xây dựng & Kế hoạch hành động" as PhanHoiKeHoach {
        [*] --> ChoTuDanhGia
        state "Chờ học viên<br/>Tự đánh giá" as ChoTuDanhGia

        ChoTuDanhGia --> DangSinhPhanHoi : Nộp Tự đánh giá
        state "Đang sinh phản hồi<br/>và dự thảo kế hoạch" as DangSinhPhanHoi

        DangSinhPhanHoi --> DangSinhPhanHoi2 : Sinh phản hồi và<br/>dự thảo kế hoạch
        state "Đang sinh phản hồi<br/>và dự thảo kế hoạch" as DangSinhPhanHoi2
    }

    PhanHoiKeHoach --> GhiChepKetQua : Xác nhận/Chỉnh sửa<br/>kế hoạch

    state "Ghi chép hồ sơ & Lưu trữ minh chứng" as GhiChepKetQua {
        [*] --> ChoHocVienNopBai
        state "Chờ học viên nộp bài<br/>Tự suy ngẫm" as ChoHocVienNopBai

        ChoHocVienNopBai --> ChoGiangVienNhanXet : Nộp Tự suy ngẫm
        state "Chờ giảng viên<br/>nhận xét" as ChoGiangVienNhanXet

        ChoGiangVienNhanXet --> HoanThienKetQua : Giảng viên nhận xét<br/>và chốt kết quả
        state "Hoàn thiện kết quả<br/>và hồ sơ" as HoanThienKetQua
    }

    GhiChepKetQua --> [*]
```

## References

- https://www.youtube.com/watch?v=6NfPY98anlE
- https://www.youtube.com/watch?v=-cpriwI6LQ0
- https://www.youtube.com/watch?v=GjSlMnZBlto
- https://www.youtube.com/watch?v=Mqmb-hfO3uo
- https://www.youtube.com/watch?v=R6oxjDdGdOI