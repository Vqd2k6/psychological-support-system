"""46 câu luận quẻ gốc, chép nguyên văn từ docs/09 mục 2.5. Test so lại với tài liệu."""

DEFAULT_QUOTES: dict[int, tuple[str, ...]] = {
    # Đại Cát
    1: (
        (
            "Hôm nay con bước chân trái ra cửa thì gặp may, bước chân phải thì gặp... quán "
            "trà sữa đang giảm giá. Nói chung là nên bước cả hai chân."
        ),
        (
            "Vũ trụ gửi tín hiệu rằng hôm nay con cực kỳ xinh đẹp/đẹp trai. Ai không thấy vậy"
            " là do mắt họ có vấn đề, không phải lỗi của con."
        ),
        (
            "Hôm nay con sẽ nhặt được một khoản tiền bất ngờ. Nếu không nhặt được ngoài đường"
            " thì khả năng cao là tìm thấy trong túi quần cũ giặt tuần trước."
        ),
        (
            "Thầy bấm đốt ngón chân thấy hôm nay con làm gì cũng suôn sẻ, ngoại trừ việc cố "
            "gắng đi ngủ sớm trước 11 giờ đêm."
        ),
        (
            "Vận khí hôm nay sáng chói như cái trán của thầy. Cứ tự tin lên, mọi chuyện khó "
            "đã có... người khác lo giùm."
        ),
        (
            "Hôm nay con có quý nhân phù trợ. Quý nhân này thường xuất hiện dưới dạng một "
            "người bạn rủ đi ăn và bao luôn chầu đó."
        ),
        (
            "Năng lượng hôm nay dồi dào, con có thể giải quyết gọn gàng mọi việc, miễn là "
            "đừng mở TikTok lên “lướt sương sương 5 phút”."
        ),
        (
            "Chúc mừng con, hôm nay là ngày hoàn hảo để bắt đầu một kế hoạch lớn. Ví dụ như "
            "kế hoạch... chiều nay ăn món gì."
        ),
        (
            "Hôm nay nhân phẩm của con bùng nổ, ra đường gặp đèn xanh liên tiếp, đặt đồ ăn "
            "thì được quán tặng thêm topping miễn phí."
        ),
        (
            "Sao chiếu mệnh hôm nay báo hiệu con sắp nhận được một tin vui. Có thể là tin báo"
            " đơn hàng của con đã giao tới bưu cục gần nhà."
        ),
        (
            "Thầy gieo ba đồng xu thì cả ba đồng đều đứng thẳng. Ý trời bảo hôm nay con cứ "
            "làm tới đi, sai thì... mình làm lại!"
        ),
        (
            "Hôm nay con tỏa ra hào quang rực rỡ khiến ai nhìn cũng thấy dễ mến, trừ con muỗi"
            " đang nhắm vào chân con tối nay."
        ),
    ),
    # Trung Cát, Cát
    2: (
        (
            "Hôm nay con sẽ nảy ra một ý tưởng rất hay, rồi quên mất ngay lập tức khi vừa mở "
            "ứng dụng ghi chú lên."
        ),
        (
            "Thầy phán hôm nay con không nên đưa ra quyết định quan trọng khi đang đói, vì "
            "khả năng cao con sẽ đặt đồ ăn hết sạch tiền trong ví."
        ),
        (
            "Hôm nay mọi thứ diễn ra bình yên đến mức lạ thường. Nếu thấy hơi buồn ngủ thì cứ"
            " ngủ đi, vũ trụ cho phép con lười một bữa."
        ),
        (
            "Con đường phía trước đang rất rộng mở, nhưng nhớ nhìn đường kẻo vấp phải cục đá "
            "hoặc dẫm trúng đuôi con mèo hàng xóm."
        ),
        (
            "Hôm nay con sẽ nhận được một tin nhắn rất quan trọng. Nội dung đại loại là thông"
            " báo cước điện thoại hoặc mã giảm giá sắp hết hạn."
        ),
        (
            "Thầy thấy hôm nay con có duyên với nước. Nhớ uống đủ 2 lít nước lọc, đừng lấy "
            "trà sữa thay nước nữa nha con."
        ),
        (
            "Hôm nay thời tiết rất đẹp để làm việc năng suất, nhưng nằm cuộn tròn trong chăn "
            "bấm điện thoại thì vẫn hợp lý hơn một chút."
        ),
        (
            "Mọi rắc rối hôm nay đều có cách giải quyết. Nếu giải quyết không được thì mình "
            "tạm thời... đi ăn một bữa thật ngon rồi tính tiếp."
        ),
        (
            "Hôm nay trí nhớ của con hoạt động hơi chập chờn. Cầm điện thoại lên định làm gì "
            "thì nhớ nghĩ kỹ lại, đừng chỉ nhìn màn hình rồi khóa máy."
        ),
        (
            "Hôm nay con sẽ gặp một người rất thú vị. Người đó chính là con ở trong gương lúc"
            " vừa mới ngủ dậy."
        ),
        (
            "Vận trình hôm nay êm đềm như mặt hồ mùa thu. Con nên tận hưởng sự bình yên này "
            "bằng cách... bớt suy nghĩ lung tung trước khi ngủ."
        ),
        (
            "Hôm nay con có cơ hội khám phá một chân trời mới, ví dụ như phát hiện ra một "
            "quán ăn vặt ngon bất ngờ ngay đầu ngõ."
        ),
        (
            "Thầy thấy hôm nay con hơi thiếu vitamin “vui vẻ”. Giải pháp đơn giản nhất là tự "
            "thưởng cho mình một món đồ nhỏ xinh."
        ),
        (
            "Hôm nay là ngày thích hợp để dọn dẹp lại căn phòng, hoặc ít nhất là dọn dẹp đống"
            " quần áo chất trên chiếc ghế thần thánh."
        ),
    ),
    # Tình duyên
    3: (
        (
            "Crush chưa rep tin nhắn không phải vì không thích con, mà vì đang bận suy nghĩ "
            "xem trả lời sao cho ngầu. Đợi thêm... vài tháng nữa xem sao."
        ),
        (
            "Hôm nay đào hoa nở rộ, ra đường dễ chạm mặt người thương. Nhớ chải tóc gọn gàng "
            "trước khi đi đổ rác hoặc xuống lấy hàng shipper."
        ),
        (
            "Tình duyên của con hôm nay giống như wifi quán cà phê: cột sóng thì căng đét "
            "nhưng bấm vào thì mãi không kết nối được."
        ),
        (
            "Người ấy đang thầm thương trộm nhớ con đấy. Thầy đoán vậy thôi chứ đúng hay "
            "không thì con tự đi mà hỏi người ta."
        ),
        (
            "Hôm nay con rất dễ rung động trước người khác giới, đặc biệt là những người mang"
            " đồ ăn tới tận cửa cho con."
        ),
        (
            "Đường tình duyên tuy hơi gập ghềnh nhưng bù lại đường ăn uống của con hôm nay "
            "cực kỳ thênh thang và bằng phẳng."
        ),
        (
            "Tín hiệu vũ trụ gửi tới người ấy đang bị nghẽn mạng. Con thử chủ động thả một "
            "chiếc icon đáng yêu xem có thông sóng không nhé."
        ),
        (
            "Hôm nay con có duyên gặp gỡ người hợp gu. Hai người có thể nói chuyện hợp nhau "
            "từ sáng tới tối, chủ yếu là bàn xem trưa nay ăn gì."
        ),
        (
            "Đừng vội buồn vì chưa có người yêu, thầy thấy duyên của con đang trên đường tới "
            "rồi, chắc tại kẹt xe nên hơi trễ một chút thôi."
        ),
        (
            "Hôm nay sức hút của con tăng nhẹ 15%. Nếu crush vẫn chưa đổ thì chắc chắn là do "
            "người đó... thiếu tinh tế."
        ),
    ),
    # Công việc, học tập, ví tiền
    4: (
        (
            "Deadline dí tới nơi rồi nhưng phong thái của con vẫn rất ung dung. Thầy nể sự "
            "bình tĩnh này, nhưng khuyên con nên mở file lên làm đi."
        ),
        (
            "Tài lộc hôm nay đang trên đường chạy tới nhà con, nhưng giữa đường lỡ rẽ ngang "
            "qua mấy sàn thương mại điện tử mất rồi."
        ),
        (
            "Ví tiền của con hôm nay có dấu hiệu giảm cân thành công. Hãy khen ngợi sự nỗ lực"
            " này của nó bằng một ly cà phê."
        ),
        (
            "Hôm nay não bộ của con tiếp thu kiến thức rất nhanh, ngoại trừ những kiến thức "
            "có trong sách vở và tài liệu công việc."
        ),
        (
            "Thầy thấy trong tương lai gần con sẽ rất giàu. Còn “gần” là bao lâu thì thầy "
            "chưa kịp hỏi tổ tiên."
        ),
        (
            "Công việc hôm nay tuy hơi nhiều nhưng chỉ cần con bắt tay vào làm, con sẽ nhận "
            "ra... nó nhiều thật sự. Cố lên nha con!"
        ),
        (
            "Hôm nay thần tài gõ cửa nhà con, nhưng thấy con đang bận ngủ nướng nên thần tài "
            "đành quay xe đi nhà khác mất rồi."
        ),
        (
            "Mọi áp lực hiện tại chỉ là thử thách tạm thời. Vượt qua được đợt này con sẽ thấy"
            " mình mạnh mẽ hơn... và thèm được đi du lịch hơn."
        ),
        (
            "Hôm nay con có khả năng hoàn thành công việc với tốc độ ánh sáng, đặc biệt là "
            "vào khoảng 30 phút cuối cùng trước giờ nộp bài."
        ),
        (
            "Tài khoản ngân hàng của con hôm nay tuy hơi yên ắng nhưng bù lại tinh thần của "
            "con vẫn rất giàu có và lạc quan."
        ),
    ),
}
