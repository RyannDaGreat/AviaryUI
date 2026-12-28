// Penguin colony census: total, largest colony, and a status label per colony.
#include <algorithm>
#include <cstdio>
#include <numeric>
#include <string>
#include <vector>

struct Colony {
    std::string name;
    int birds;
};

constexpr const char *status(int birds) {
    return birds >= 1000 ? "thriving" : birds >= 200 ? "stable" : "fragile";
}

int main() {
    const std::vector<Colony> colonies{
        {"Ross Point", 1240},
        {"Cape Ardent", 860},
        {"Shelf Rock", 2310},
        {"Little Floe", 95},
    };

    const int total = std::accumulate(
        colonies.begin(), colonies.end(), 0,
        [](int sum, const Colony &c) { return sum + c.birds; });

    const auto largest = std::max_element(
        colonies.begin(), colonies.end(),
        [](const Colony &a, const Colony &b) { return a.birds < b.birds; });

    for (const auto &[name, birds] : colonies) {
        std::printf("%-12s %5d  %s\n", name.c_str(), birds, status(birds));
    }

    std::printf("Total: %d\n", total);
    std::printf("Largest: %s (%d)\n", largest->name.c_str(), largest->birds);
}
