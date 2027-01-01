# R188607 Base ItemDesc Resource — Retrieval Notes

Date: 2026-12-19

## Authoritative source

Repository: https://github.com/Vaelith7K/TalesRunner-R188607-Server-Research

- Base ItemDesc: `script/clientiteminfo/tblavataritemdesc.txt`
- Blob SHA: `cf0cca0a8ff569c4d12c6db1e54141f198caa9d3`
- Recorded size: 60,536,284 bytes
- ItemDescEx: `script/clientiteminfo/tblavataritemdescex.txt`
- ItemDescEx blob SHA: `fc51cef7123a7fdd398a7faf2b7c05a3e6ae8b92`

## Encoding and retrieved bytes

The base resource is UTF-16LE with BOM and CRLF. The first line is `_talesrunner_`. The header begins:

```text
fdItemNum,fdBillingItemID,fdType,fdCharacter,fdPosition,fdItemKind,fdGameMoney,fdFarmPoint,fdCash,fdGuildPoint,fdContributionPoint,fdItemName,fdItemCategory,fd...
```

The GitHub connector's UTF-8 path rejects the file because it is UTF-16LE. Base64 retrieval can address individual lines, but the returned payload is truncated to a short prefix (line 2 returned only 45 decoded bytes). It cannot establish the complete header or the name at positional field index 20. Direct raw URL retrieval from the execution runtime was blocked by unavailable DNS/network access.

ItemDescEx is UTF-16LE as well. Its six-column header is confirmed:

```text
fdNum,fdVirtualItemDescNum,fdSupplyItemDescNum,fdHasExpireTime,fdExpireMinute,fdCount
```

## Conclusions / stop condition

- The correct R188607 source repository and exact blobs are now grounded.
- Do not guess the base ItemDesc column at zero-based index 20 from a different revision or SQL DDL.
- Continue parser/callsite analysis until complete blob bytes are available through an export-capable route.
- No production code, SQL, opcode mapping, or runtime configuration was changed in this retrieval pass.
