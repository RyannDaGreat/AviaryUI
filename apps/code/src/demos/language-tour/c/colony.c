/* Penguin colony census: total, largest colony, and a status label per colony. */
#include <stdio.h>

typedef struct {
    const char *name;
    int birds;
} Colony;

static const char *status(int birds) {
    if (birds >= 1000) return "thriving";
    if (birds >= 200) return "stable";
    return "fragile";
}

int main(void) {
    const Colony colonies[] = {
        {"Ross Point", 1240},
        {"Cape Ardent", 860},
        {"Shelf Rock", 2310},
        {"Little Floe", 95},
    };
    const size_t count = sizeof colonies / sizeof colonies[0];

    int total = 0;
    const Colony *largest = &colonies[0];

    for (size_t i = 0; i < count; i++) {
        const Colony *c = &colonies[i];
        total += c->birds;
        if (c->birds > largest->birds) largest = c;
        printf("%-12s %5d  %s\n", c->name, c->birds, status(c->birds));
    }

    printf("Total: %d\n", total);
    printf("Largest: %s (%d)\n", largest->name, largest->birds);
    return 0;
}
