"""
Standalone Python CLI tool to check & use Picsart credits via:
  1. Picsart `gen-ai` CLI (isolated per-account `cli_profile`)
  2. Picsart REST API (`X-Picsart-API-Key`)

Examples:
  # 1. CLI mode (per-account profile)
  python scripts/picsart_credit_tool.py cli-login --profile email_2
  python scripts/picsart_credit_tool.py cli-status --profile email_2
  python scripts/picsart_credit_tool.py cli-credits --profile email_2
  python scripts/picsart_credit_tool.py cli-image --profile email_2 --prompt "a minimalist logo of a cloud" --download ./out
  python scripts/picsart_credit_tool.py cli-removebg --profile email_2 --input ./photo.jpg --download ./out
  python scripts/picsart_credit_tool.py cli-upscale --profile email_2 --input ./photo.jpg --download ./out

  # 2. REST API mode (X-Picsart-API-Key)
  python scripts/picsart_credit_tool.py api-balance --api-key YOUR_KEY
  python scripts/picsart_credit_tool.py api-removebg --api-key YOUR_KEY --image-url https://example.com/a.jpg
  python scripts/picsart_credit_tool.py api-upscale --api-key YOUR_KEY --image-path ./photo.jpg --factor 2
  python scripts/picsart_credit_tool.py api-text2image --api-key YOUR_KEY --prompt "sunset over ocean"
"""

import argparse
from dataclasses import asdict
import json
from pathlib import Path
import sys

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.services.picsart_python_client import PicsartCLIClient, PicsartRestClient


def _print_json(obj) -> None:
    print(json.dumps(obj, ensure_ascii=False, indent=2, default=str))


def main() -> int:
    parser = argparse.ArgumentParser(description="FlowPicsart Python Credit Tool (CLI + REST API)")
    sub = parser.add_subparsers(dest="cmd", required=True)

    # --- CLI subcommands ---
    p_login = sub.add_parser("cli-login", help="Tạo link OAuth để đăng nhập `gen-ai` CLI cho profile riêng")
    p_login.add_argument("--profile", required=True, help="Tên profile (vd: email_2)")

    p_status = sub.add_parser("cli-status", help="Xem trạng thái đăng nhập & credit thật của profile CLI")
    p_status.add_argument("--profile", default=None, help="Tên profile (bỏ trống = mặc định)")

    p_credits = sub.add_parser("cli-credits", help="Lấy số dư credit thật từ profile CLI")
    p_credits.add_argument("--profile", default=None, help="Tên profile (bỏ trống = mặc định)")

    p_img = sub.add_parser("cli-image", help="Tạo ảnh bằng credit của profile CLI")
    p_img.add_argument("--profile", default=None)
    p_img.add_argument("--prompt", required=True)
    p_img.add_argument("--model", default=None)
    p_img.add_argument("--download", default=None, help="Thư mục tải ảnh kết quả")
    p_img.add_argument("--max-cost", type=int, default=None)

    p_rmbg = sub.add_parser("cli-removebg", help="Tách nền ảnh bằng credit của profile CLI")
    p_rmbg.add_argument("--profile", default=None)
    p_rmbg.add_argument("--input", required=True, help="Đường dẫn file ảnh hoặc URL")
    p_rmbg.add_argument("--model", default=None)
    p_rmbg.add_argument("--download", default=None)
    p_rmbg.add_argument("--max-cost", type=int, default=None)

    p_up = sub.add_parser("cli-upscale", help="Upscale ảnh bằng credit của profile CLI")
    p_up.add_argument("--profile", default=None)
    p_up.add_argument("--input", required=True, help="Đường dẫn file ảnh hoặc URL")
    p_up.add_argument("--model", default=None)
    p_up.add_argument("--download", default=None)
    p_up.add_argument("--max-cost", type=int, default=None)

    # --- REST API subcommands ---
    p_bal = sub.add_parser("api-balance", help="Kiểm tra số dư credit qua Picsart REST API Key")
    p_bal.add_argument("--api-key", required=True)

    p_api_rm = sub.add_parser("api-removebg", help="Tách nền ảnh qua Picsart REST API")
    p_api_rm.add_argument("--api-key", required=True)
    p_api_rm.add_argument("--image-url", default=None)
    p_api_rm.add_argument("--image-path", default=None)

    p_api_up = sub.add_parser("api-upscale", help="Upscale ảnh qua Picsart REST API")
    p_api_up.add_argument("--api-key", required=True)
    p_api_up.add_argument("--image-url", default=None)
    p_api_up.add_argument("--image-path", default=None)
    p_api_up.add_argument("--factor", type=int, default=2)

    p_api_t2i = sub.add_parser("api-text2image", help="Tạo ảnh từ prompt qua Picsart GenAI REST API")
    p_api_t2i.add_argument("--api-key", required=True)
    p_api_t2i.add_argument("--prompt", required=True)
    p_api_t2i.add_argument("--width", type=int, default=1024)
    p_api_t2i.add_argument("--height", type=int, default=1024)
    p_api_t2i.add_argument("--count", type=int, default=1)

    args = parser.parse_args()

    if args.cmd == "cli-login":
        client = PicsartCLIClient(cli_profile=args.profile)
        _print_json(asdict(client.start_login()))
        return 0
    if args.cmd == "cli-status":
        client = PicsartCLIClient(cli_profile=args.profile)
        _print_json(asdict(client.get_status()))
        return 0
    if args.cmd == "cli-credits":
        client = PicsartCLIClient(cli_profile=args.profile)
        _print_json({"cli_profile": args.profile, "credits": client.get_credits()})
        return 0
    if args.cmd == "cli-image":
        client = PicsartCLIClient(cli_profile=args.profile)
        res = client.generate_image(args.prompt, model=args.model, download_dir=args.download, max_cost=args.max_cost)
        _print_json(asdict(res))
        return 0 if res.success else 1
    if args.cmd == "cli-removebg":
        client = PicsartCLIClient(cli_profile=args.profile)
        res = client.remove_bg(args.input, model=args.model, download_dir=args.download, max_cost=args.max_cost)
        _print_json(asdict(res))
        return 0 if res.success else 1
    if args.cmd == "cli-upscale":
        client = PicsartCLIClient(cli_profile=args.profile)
        res = client.upscale(args.input, model=args.model, download_dir=args.download, max_cost=args.max_cost)
        _print_json(asdict(res))
        return 0 if res.success else 1

    if args.cmd == "api-balance":
        rest = PicsartRestClient(api_key=args.api_key)
        res = rest.get_balance()
        _print_json(asdict(res))
        return 0 if res.success else 1
    if args.cmd == "api-removebg":
        rest = PicsartRestClient(api_key=args.api_key)
        res = rest.remove_bg(image_url=args.image_url, image_path=args.image_path)
        _print_json(asdict(res))
        return 0 if res.success else 1
    if args.cmd == "api-upscale":
        rest = PicsartRestClient(api_key=args.api_key)
        res = rest.upscale(image_url=args.image_url, image_path=args.image_path, upscale_factor=args.factor)
        _print_json(asdict(res))
        return 0 if res.success else 1
    if args.cmd == "api-text2image":
        rest = PicsartRestClient(api_key=args.api_key)
        res = rest.text_to_image(prompt=args.prompt, width=args.width, height=args.height, count=args.count)
        _print_json(asdict(res))
        return 0 if res.success else 1

    return 1


if __name__ == "__main__":
    raise SystemExit(main())
