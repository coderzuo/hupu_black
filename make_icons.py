import struct, zlib, os

def make_png(size, color=(232, 62, 62)):
    def chunk(name, data):
        c = zlib.crc32(name + data) & 0xffffffff
        return struct.pack('>I', len(data)) + name + data + struct.pack('>I', c)
    r, g, b = color
    raw = b''
    for y in range(size):
        raw += b'\x00'
        for x in range(size):
            cx, cy = x - size/2, y - size/2
            dist = (cx**2 + cy**2) ** 0.5
            if dist < size*0.45:
                raw += bytes([r, g, b, 255])
            else:
                raw += bytes([0, 0, 0, 0])
    compressed = zlib.compress(raw)
    ihdr = struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr) + chunk(b'IDAT', compressed) + chunk(b'IEND', b''))

base = r'C:\Users\zx\Documents\dev\hupu_black\icons'
os.makedirs(base, exist_ok=True)
for size in [16, 48, 128]:
    with open(os.path.join(base, 'icon%d.png' % size), 'wb') as f:
        f.write(make_png(size))
    print('icon%d.png created' % size)
