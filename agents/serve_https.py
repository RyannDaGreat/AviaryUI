"""
Command. Serve a folder over https with a given certificate (for secure-context browser features on the LAN).

Usage: python3 serve_https.py <folder> <port> <cert dir>
"""
import functools
import http.server
import ssl

import fire


def serve(folder, port, cert_dir):
    """Command. Serves folder on 0.0.0.0:port over https using cert_dir/cert.pem and cert_dir/key.pem; runs until killed."""
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=folder)
    server = http.server.ThreadingHTTPServer(("0.0.0.0", int(port)), handler)
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(f"{cert_dir}/cert.pem", f"{cert_dir}/key.pem")
    server.socket = context.wrap_socket(server.socket, server_side=True)
    server.serve_forever()


if __name__ == "__main__":
    fire.Fire(serve)
