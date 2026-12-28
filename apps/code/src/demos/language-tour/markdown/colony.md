# Penguin colony census

Head counts for **2026**, one row per colony. A colony is *thriving* at 1000 birds or more, *stable* at 200 or more, and *fragile* below that.

| Colony      | Birds | Status   |
| ----------- | ----: | -------- |
| Ross Point  |  1240 | thriving |
| Cape Ardent |   860 | stable   |
| Shelf Rock  |  2310 | thriving |
| Little Floe |    95 | fragile  |

- **Total:** 4505 birds
- **Largest:** Shelf Rock (2310)
- Smallest colony: `Little Floe`, which needs a follow-up count.

## Notes

1. Counts are taken from the ridge at dawn.
2. Chicks are not included.

> A colony that shrinks two years in a row gets flagged for review.

```python
total = sum(c["birds"] for c in colonies)
```

See the [full census](colony.md) for details.
