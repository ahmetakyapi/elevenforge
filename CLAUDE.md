@AGENTS.md

## Commit yazarı

Commitler her zaman `Ahmet Akyapı <ahmetakyapii@gmail.com>` adına atılır;
yazarı yalnızca "Claude" olan commit atılmaz. Claude, mesajın sonundaki
`Co-Authored-By: Claude …` satırıyla ortak yazar olarak görünür. Oturum
başında, ilk committen önce:

```bash
git config user.name "Ahmet Akyapı"
git config user.email "ahmetakyapii@gmail.com"
```

Bu kural sahibinin tüm repolarında geçerli (9 Ekim 2026).

## Kaldığın Yer

Oturuma `docs/ROUTEMAP.md` okuyarak başla: durum, sahibinin tasarım kuralları,
sıradaki işler ve öncelikleri orada. Bitirdiğin işi orada işaretle, yeni
bulduğunu oraya ekle. Ayrıntılı bulgular `docs/denetim/` altında.
