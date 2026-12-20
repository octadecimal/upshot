import errno
import socket
import sys

port = int(sys.argv[1])
operation = sys.argv[2]
with socket.socket() as sock:
    if operation == "listening":
        sock.settimeout(0.2)
        sys.exit(sock.connect_ex(("127.0.0.1", port)) != 0)
    try:
        sock.bind(("127.0.0.1", port))
    except OSError as error:
        if operation != "privileged" or error.errno != errno.EACCES:
            raise
    else:
        if operation != "hold":
            sys.exit("Unprivileged process bound the protected port")
        sock.listen()
        print("ready", flush=True)
        sys.stdin.read()
