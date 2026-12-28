// Penguin colony census: total, largest colony, and a status label per colony.
package main

import "fmt"

type Colony struct {
	Name  string
	Birds int
}

func (c Colony) Status() string {
	switch {
	case c.Birds >= 1000:
		return "thriving"
	case c.Birds >= 200:
		return "stable"
	}
	return "fragile"
}

func main() {
	colonies := []Colony{
		{"Ross Point", 1240},
		{"Cape Ardent", 860},
		{"Shelf Rock", 2310},
		{"Little Floe", 95},
	}

	total, largest := 0, colonies[0]
	for _, c := range colonies {
		total += c.Birds
		if c.Birds > largest.Birds {
			largest = c
		}
		fmt.Printf("%-12s %5d  %s\n", c.Name, c.Birds, c.Status())
	}

	fmt.Println("Total:", total)
	fmt.Printf("Largest: %s (%d)\n", largest.Name, largest.Birds)
}
