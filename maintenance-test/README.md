# TEST — Chế độ bảo trì riêng cho Chủ sở hữu (29/11/2026)
**Draft thiết kế, chưa đủ điều kiện chạy production.** SQL trong thư mục này là bản ứng viên, không phải migration tự động. Chưa chạy SQL, chưa sửa loader/auth chính thức.

## Tiêu chí chấp nhận
- Nút Bật/Tắt bảo trì cạnh Đăng xuất, chỉ hiển thị cho owner; xác nhận trước khi bật. Trạng thái đọc từ Supabase, mặc định tắt, không ghi localStorage.
- Owner hoạt động bình thường cả khi bật, kể cả đăng nhập lại/đổi thiết bị. Xác minh role bằng dữ liệu máy chủ, không tin tham số URL hay localStorage.
- Người khác không được mở chức năng sau đăng nhập; khi đang sử dụng thì kiểm tra định kỳ và khi quay lại tab, hiện màn bảo trì, ngừng chức năng; tắt bảo trì cho phép đăng nhập lại. Không xóa IndexedDB/TKB/GA.
- Kiểm tra trước khi phát tín hiệu auth ready và trước khi tải chức năng; tránh flash dữ liệu. Lỗi đọc trạng thái không được giả định là đang mở; có thử lại, tránh khóa owner.
- Kiểm tra server-side: restrictive RLS trên mọi bảng và storage bucket nghiệp vụ liên quan, kiểm tra các RPC SECURITY DEFINER và Edge Functions (không dựa riêng vào RLS); giữ đường đọc trạng thái, xác minh owner, đăng nhập và tắt bảo trì. Không cấp thêm quyền dữ liệu.
- GitHub Pages public vẫn phục vụ file tĩnh; dữ liệu đã tải xuống/cache không thể thu hồi. Không tuyên bố chặn hoàn toàn API cho tới khi kiểm thử backend.
- Không thay đổi quy tắc phân công, GA, TKB, chính sách phân quyền hiện có khi tắt.

## Nghiệm thu bắt buộc
1. Kiểm tra schema/policy/function thực tế của Supabase; đối chiếu với migration repo.
2. Chạy SQL trên môi trường thử, kiểm tra owner, giáo viên, trưởng nhóm, trưởng chuyên môn, anon; thử gọi RPC toggle trực tiếp với từng vai trò.
3. Bật bảo trì từ thiết bị owner; kiểm tra thiết bị khác đang mở và đăng nhập mới, thử API trực tiếp (bảng, storage, RPC, edge function). Kiểm tra owner vẫn dùng được và tắt được.
4. Tắt bảo trì; kiểm tra phục hồi quyền như cũ, TKB/GA còn nguyên. Kiểm tra hết hạn session, lỗi mạng, reload, nhiều tab, hiệu năng iPhone.
5. Có rollback riêng và xác minh đầy đủ rồi mới trình CHỐT bản TEST. Không tự chạy SQL production hoặc merge main trong draft này.

## Trạng thái hiện tại
Chỉ có bản ứng viên control plane SQL. Chưa tích hợp giao diện, enforcement, chưa chạy hoặc kiểm thử DB. Cần kết nối Supabase hoặc môi trường staging đã được cấp quyền.
