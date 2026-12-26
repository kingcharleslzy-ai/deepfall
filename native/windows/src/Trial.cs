// The trial's own words with Deepfall's relay: an invite code is traded for a pass, which is then kept and used like a key
// (Maker.Trial). The code is sent once and kept nowhere. What the relay says of time and money comes through the host.
using System;
using System.Globalization;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using Microsoft.Win32;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace Deepfall
{
    static class Trial
    {
        // This computer for the relay, always the same and telling nothing: a hash of Windows' own number for the installation.
        static string Device()
        {
            using var k = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Cryptography");
            using var sha = SHA256.Create();
            return string.Concat(sha.ComputeHash(Encoding.UTF8.GetBytes("deepfall-trial:" + k?.GetValue("MachineGuid"))).Select(b => b.ToString("x2")));
        }

        // The pass, or null and why not, in the relay's own cases.
        public static async Task<(string? pass, FormattableString said)> Redeem(string code)
        {
            FormattableString wrong = $"这个邀请码用不了：可能输错了，或者已经用满、过期了。", unreachable = $"连不上试用服务器，看看网络再试。";
            if (code.Length > 64) return (null, wrong);
            ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
            using var http = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false }) { Timeout = TimeSpan.FromSeconds(12) };
            var asked = new JObject { ["code"] = code, ["device"] = Device(), ["offset"] = (int)DateTimeOffset.Now.Offset.TotalMinutes };
            try
            {
                using var answer = await http.PostAsync(Maker.Relay + "/v1/trial/redeem", new StringContent(asked.ToString(Formatting.None), Encoding.UTF8, "application/json"));
                var body = JObject.Parse(await answer.Content.ReadAsStringAsync());
                if (answer.StatusCode == HttpStatusCode.OK && (string?)body["pass"] is string pass && Regex.IsMatch(pass, @"^[A-Za-z0-9_.-]{16,200}\z"))
                    return (pass, (double?)body["minutes_limit"] is double daily && (DateTime?)body["ends"] is DateTime end
                        ? $"好了，直接用吧。每天能用 {(int)daily / 60} 小时，到 {end.ToLocalTime():M 月 d 日}。" : (FormattableString)$"好了，直接用吧。");
                return (null, (string?)body.SelectToken("error.code") switch
                {
                    "trial_code" => wrong,
                    "trial_tries" => $"试的次数太多了，过一会儿再来。",
                    "unsupported_country_region_territory" => $"你所在的地区用不了试用，可以填自己的 Key。",
                    "trial_paused" => $"试用暂时停了，晚点再来，或者先用自己的 Key。",
                    "trial_busy" => $"试用这会儿有点挤，等几秒再试。",
                    _ => unreachable,
                });
            }
            catch (Exception e) when (e is HttpRequestException or OperationCanceledException or JsonException or ArgumentException or InvalidCastException or FormatException) { return (null, unreachable); }
        }

        // The day's time is used up, until the relay's midnight.
        public static bool Spent(JObject? t) => (double?)t?["minutes"] <= 0 && Today(t!);
        public static readonly FormattableString Tomorrow = $"今天的试用时间用完了，明天接着来。等不及就在设置里换成自己的 Key。";
        // What the relay said of the minutes is of the day before once this passes.
        static bool Today(JObject t) => DateTimeOffset.Now.ToUnixTimeSeconds() < (double?)t["resets"];

        // The trial's line in the settings: why it no longer works, or what is left of today's time and on the code.
        public static FormattableString? Status(JObject? t)
        {
            if ((string?)t?["note"] is string note) return $"{note}";
            if (Spent(t)) return Tomorrow;
            if (!((double?)t?["left"] is double left)) return null;
            var m = (int)((double?)t![Today(t) ? "minutes" : "minutes_limit"] ?? 0);
            FormattableString time = m < 60 ? $"{m} 分钟" : m % 60 == 0 ? $"{m / 60} 小时" : (FormattableString)$"{m / 60} 小时 {m % 60} 分";
            return $"今天还能用 {time} · 这个码还剩 {(left < 1 ? left.ToString("0.00", CultureInfo.InvariantCulture) : ((int)left).ToString())} 美元，大家合用 · 到 {((DateTime?)t["ends"])?.ToLocalTime():M 月 d 日}";
        }
    }
}
