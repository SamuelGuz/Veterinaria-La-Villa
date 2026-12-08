// Ayudante de impresión directa por USB (clase USB Printing), sin driver ni cola de Windows.
// Se compila con el csc.exe que trae Windows (.NET Framework 4, C# 5).
//
//   vlv-usbprint listar                    -> [{"ruta":"...","nombre":"..."}]
//   vlv-usbprint estado   <ruta>           -> {"respondio":..,"tapaAbierta":..,"sinPapel":..,"error":..}
//   vlv-usbprint imprimir <ruta> <archivo> -> {"ok":true,"bytes":N}  |  código 2 si la impresora reporta un problema
//
// Siempre responde una línea JSON por la salida estándar.
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using Microsoft.Win32.SafeHandles;

public static class VlvUsbPrint
{
    static Guid GUID_USBPRINT = new Guid("28d78fad-5a12-11d1-ae5b-0000f803a8c2");
    const int DIGCF_PRESENT = 0x2, DIGCF_DEVICEINTERFACE = 0x10;
    const uint GENERIC_RW = 0xC0000000, OPEN_EXISTING = 3, IOCTL_GET_1284_ID = 0x220034;

    [StructLayout(LayoutKind.Sequential)]
    struct SP_DEVICE_INTERFACE_DATA { public int cbSize; public Guid InterfaceClassGuid; public int Flags; public IntPtr Reserved; }

    [DllImport("setupapi.dll", SetLastError = true)]
    static extern IntPtr SetupDiGetClassDevs(ref Guid g, IntPtr e, IntPtr h, int f);
    [DllImport("setupapi.dll", SetLastError = true)]
    static extern bool SetupDiEnumDeviceInterfaces(IntPtr s, IntPtr d, ref Guid g, int i, ref SP_DEVICE_INTERFACE_DATA data);
    [DllImport("setupapi.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    static extern bool SetupDiGetDeviceInterfaceDetail(IntPtr s, ref SP_DEVICE_INTERFACE_DATA data, IntPtr detail, int size, out int req, IntPtr dev);
    [DllImport("setupapi.dll")]
    static extern bool SetupDiDestroyDeviceInfoList(IntPtr s);
    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    static extern SafeFileHandle CreateFile(string n, uint acc, uint share, IntPtr sec, uint disp, uint flags, IntPtr t);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool WriteFile(SafeFileHandle h, byte[] b, int n, out int w, IntPtr o);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool ReadFile(SafeFileHandle h, byte[] b, int n, out int r, IntPtr o);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool CancelIoEx(SafeFileHandle h, IntPtr o);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool DeviceIoControl(SafeFileHandle h, uint code, IntPtr inB, int inS, byte[] outB, int outS, out int ret, IntPtr ov);

    static string Json(string s)
    {
        return "\"" + (s ?? "").Replace("\\", "\\\\").Replace("\"", "\\\"") + "\"";
    }

    static SafeFileHandle Abrir(string ruta)
    {
        var h = CreateFile(ruta, GENERIC_RW, 3, IntPtr.Zero, OPEN_EXISTING, 0, IntPtr.Zero);
        if (h.IsInvalid) throw new Exception("No se encontró la impresora (error " + Marshal.GetLastWin32Error() + "). Revisa que esté encendida y conectada.");
        return h;
    }

    static bool EsDispositivoUsb(string ruta) { return ruta.StartsWith(@"\\?\usb#", StringComparison.OrdinalIgnoreCase); }

    static List<string> Rutas()
    {
        var lista = new List<string>();
        IntPtr set = SetupDiGetClassDevs(ref GUID_USBPRINT, IntPtr.Zero, IntPtr.Zero, DIGCF_PRESENT | DIGCF_DEVICEINTERFACE);
        try
        {
            for (int i = 0; ; i++)
            {
                var data = new SP_DEVICE_INTERFACE_DATA(); data.cbSize = Marshal.SizeOf(data);
                if (!SetupDiEnumDeviceInterfaces(set, IntPtr.Zero, ref GUID_USBPRINT, i, ref data)) break;
                int req; SetupDiGetDeviceInterfaceDetail(set, ref data, IntPtr.Zero, 0, out req, IntPtr.Zero);
                IntPtr buf = Marshal.AllocHGlobal(req);
                try
                {
                    Marshal.WriteInt32(buf, IntPtr.Size == 8 ? 8 : 6);
                    if (SetupDiGetDeviceInterfaceDetail(set, ref data, buf, req, out req, IntPtr.Zero))
                        lista.Add(Marshal.PtrToStringUni(new IntPtr(buf.ToInt64() + 4)));
                }
                finally { Marshal.FreeHGlobal(buf); }
            }
        }
        finally { SetupDiDestroyDeviceInfoList(set); }
        return lista;
    }

    // Nombre del modelo desde la identificación IEEE 1284 ("MODEL:STAR-TP80NC-M;")
    static string Nombre(string ruta)
    {
        try
        {
            using (var h = Abrir(ruta))
            {
                var b = new byte[1024]; int n;
                if (!DeviceIoControl(h, IOCTL_GET_1284_ID, IntPtr.Zero, 0, b, b.Length, out n, IntPtr.Zero) || n <= 2) return "Impresora USB";
                string id = Encoding.ASCII.GetString(b, 2, n - 2);
                string fabricante = Campo(id, "MANUFACTURER", "MFG"), modelo = Campo(id, "MODEL", "MDL");
                string nombre = (fabricante + " " + modelo).Trim();
                return nombre.Length > 0 ? nombre : "Impresora USB";
            }
        }
        catch { return "Impresora USB"; }
    }

    static string Campo(string id, string largo, string corto)
    {
        foreach (var parte in id.Split(';'))
        {
            int p = parte.IndexOf(':');
            if (p < 0) continue;
            string clave = parte.Substring(0, p).Trim().ToUpperInvariant();
            if (clave == largo || clave == corto) return parte.Substring(p + 1).Trim();
        }
        return "";
    }

    // Estado en tiempo real (DLE EOT n). -1 = no respondió.
    static int Consultar(SafeFileHandle h, byte n)
    {
        int w; WriteFile(h, new byte[] { 0x10, 0x04, n }, 3, out w, IntPtr.Zero);
        var limite = DateTime.Now.AddMilliseconds(1500);
        while (DateTime.Now < limite)
        {
            var buf = new byte[8]; int leidos = -1;
            var hilo = new Thread(() => { int r; if (ReadFile(h, buf, 8, out r, IntPtr.Zero)) leidos = r; });
            hilo.Start();
            if (!hilo.Join(600)) { CancelIoEx(h, IntPtr.Zero); hilo.Join(300); continue; }
            if (leidos > 0) return buf[leidos - 1];
            Thread.Sleep(100);
        }
        return -1;
    }

    class Estado { public bool Respondio, TapaAbierta, SinPapel, Error; }

    static Estado LeerEstado(string ruta)
    {
        var e = new Estado();
        if (!EsDispositivoUsb(ruta)) return e; // archivo u otro destino: no hay a quién preguntar
        using (var h = Abrir(ruta))
        {
            // Algunas veces, tras una venta, la impresora tarda minutos en volver a contestar (pero sí imprime):
            // si no contesta la primera consulta no se espera la segunda, para no demorar el ticket
            int causa = Consultar(h, 2), papel = causa >= 0 ? Consultar(h, 4) : -1;
            e.Respondio = causa >= 0 || papel >= 0;
            if (causa >= 0) { e.TapaAbierta = (causa & 0x04) != 0; e.Error = (causa & 0x40) != 0; e.SinPapel = (causa & 0x20) != 0; }
            if (papel >= 0 && (papel & 0x60) == 0x60) e.SinPapel = true;
        }
        return e;
    }

    static string EstadoJson(Estado e)
    {
        return string.Format("{{\"respondio\":{0},\"tapaAbierta\":{1},\"sinPapel\":{2},\"error\":{3}}}",
            e.Respondio ? "true" : "false", e.TapaAbierta ? "true" : "false", e.SinPapel ? "true" : "false", e.Error ? "true" : "false");
    }

    public static int Main(string[] args)
    {
        try
        {
            string accion = args.Length > 0 ? args[0] : "";
            if (accion == "listar")
            {
                var partes = new List<string>();
                foreach (var r in Rutas()) partes.Add("{\"ruta\":" + Json(r) + ",\"nombre\":" + Json(Nombre(r)) + "}");
                Console.WriteLine("[" + string.Join(",", partes.ToArray()) + "]");
                return 0;
            }
            if (accion == "estado" && args.Length >= 2)
            {
                Console.WriteLine(EstadoJson(LeerEstado(args[1])));
                return 0;
            }
            if (accion == "imprimir" && args.Length >= 3)
            {
                var e = LeerEstado(args[1]);
                if (e.TapaAbierta || e.SinPapel || e.Error)
                {
                    Console.WriteLine("{\"ok\":false,\"estado\":" + EstadoJson(e) + "}");
                    return 2;
                }
                byte[] datos = File.ReadAllBytes(args[2]);
                int total = 0;
                using (var h = Abrir(args[1]))
                {
                    for (int off = 0; off < datos.Length; off += 4096)
                    {
                        int n = Math.Min(4096, datos.Length - off); var trozo = new byte[n];
                        Array.Copy(datos, off, trozo, 0, n); int w;
                        if (!WriteFile(h, trozo, n, out w, IntPtr.Zero)) throw new Exception("Error al enviar a la impresora (" + Marshal.GetLastWin32Error() + ")");
                        total += w;
                    }
                }
                Console.WriteLine("{\"ok\":true,\"bytes\":" + total + "}");
                return 0;
            }
            Console.WriteLine("{\"ok\":false,\"error\":\"uso: listar | estado <ruta> | imprimir <ruta> <archivo>\"}");
            return 1;
        }
        catch (Exception ex)
        {
            Console.WriteLine("{\"ok\":false,\"error\":" + Json(ex.Message) + "}");
            return 1;
        }
    }
}
