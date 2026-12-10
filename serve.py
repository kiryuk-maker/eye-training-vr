# -*- coding: utf-8 -*-
"""
ゲームを同じ Wi-Fi の Quest から開くための HTTPS サーバー。

  python serve.py           https://<PCのIP>:8443/ で配信（初回に自己署名証明書を作る）
  python serve.py --http    http://localhost:8765/ （PC での動作確認用、VR は不可）

WebXR は https でないと動かないため、自己署名証明書を使う。
Quest のブラウザで警告が出たら「詳細設定」→「(IP) にアクセスする」で進む。
"""
import datetime, http.server, ipaddress, os, socket, ssl, sys
from functools import partial

HERE = os.path.dirname(os.path.abspath(__file__))
CERT = os.path.join(HERE, "cert", "cert.pem")
KEY = os.path.join(HERE, "cert", "key.pem")
def lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))  # 実際には送信しない（経路の確認だけ）
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


def port_in_use(port):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.5)
        return s.connect_ex(("127.0.0.1", port)) == 0


def make_cert(ip):
    from cryptography import x509
    from cryptography.x509.oid import NameOID
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    os.makedirs(os.path.dirname(CERT), exist_ok=True)
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "EyeTraining local")])
    now = datetime.datetime.now(datetime.timezone.utc)
    alt = [x509.DNSName("localhost"), x509.IPAddress(ipaddress.ip_address("127.0.0.1")), x509.IPAddress(ipaddress.ip_address(ip))]
    cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key())
            .serial_number(x509.random_serial_number()).not_valid_before(now - datetime.timedelta(days=1))
            .not_valid_after(now + datetime.timedelta(days=825))
            .add_extension(x509.SubjectAlternativeName(alt), critical=False)
            .sign(key, hashes.SHA256()))
    with open(KEY, "wb") as f:
        f.write(key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.TraditionalOpenSSL, serialization.NoEncryption()))
    with open(CERT, "wb") as f:
        f.write(cert.public_bytes(serialization.Encoding.PEM))
    with open(CERT + ".ip", "w") as f:
        f.write(ip)


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mjs": "text/javascript"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def main():
    handler = partial(Handler, directory=HERE)
    if "--http" in sys.argv:
        port = 8765
        httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
        print(f"http://localhost:{port}/", flush=True)
    else:
        if port_in_use(8443):
            print("すでにサーバーが起動しています（別の黒い窓）。", flush=True)
            print("新しくしたいときは、前の窓を閉じてから、もう一度起動してください。", flush=True)
            return
        ip = lan_ip()
        old_ip = open(CERT + ".ip").read().strip() if os.path.exists(CERT + ".ip") else None
        if not os.path.exists(CERT) or old_ip != ip:
            make_cert(ip)
        port = 8443
        httpd = http.server.ThreadingHTTPServer(("0.0.0.0", port), handler)
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.load_cert_chain(CERT, KEY)
        httpd.socket = ctx.wrap_socket(httpd.socket, server_side=True)
        print("Quest のブラウザでこのアドレスを開いてください:", flush=True)
        print(f"   https://{ip}:{port}/", flush=True)
        print("（警告が出たら「詳細設定」→ アクセスする。止めるときは Ctrl+C）", flush=True)
    httpd.serve_forever()


if __name__ == "__main__":
    main()
