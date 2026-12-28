# Penguin colony census: colonies as data, with the total, largest colony, and status computed.

terraform {
  required_version = ">= 1.5"
}

variable "colonies" {
  description = "Head count per colony"
  type        = map(number)
  default = {
    "Ross Point"  = 1240
    "Cape Ardent" = 860
    "Shelf Rock"  = 2310
    "Little Floe" = 95
  }
}

locals {
  status  = {
    for name, birds in var.colonies :
    name => birds >= 1000 ? "thriving" : birds >= 200 ? "stable" : "fragile"
  }
  counts  = values(var.colonies)
  # Terraform has no sum(), so add the four counts by hand.
  total   = local.counts[0] + local.counts[1] + local.counts[2] + local.counts[3]
  largest = [for name, birds in var.colonies : name if birds == max(values(var.colonies)...)][0]
}

output "census" {
  value = [
    for name, birds in var.colonies : "${name}: ${birds} (${local.status[name]})"
  ]
}

output "total" {
  value = local.total
}

output "largest" {
  value = "${local.largest} (${var.colonies[local.largest]})"
}
