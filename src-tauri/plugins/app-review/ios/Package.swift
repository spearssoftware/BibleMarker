// swift-tools-version:5.3

import PackageDescription

let package = Package(
  name: "biblemarker-app-review",
  platforms: [
    .macOS(.v10_13),
    .iOS(.v13),
  ],
  products: [
    .library(
      name: "biblemarker-app-review",
      type: .static,
      targets: ["biblemarker-app-review"])
  ],
  dependencies: [
    // Copied here from the tauri crate by build.rs.
    .package(name: "Tauri", path: "../.tauri/tauri-api")
  ],
  targets: [
    .target(
      name: "biblemarker-app-review",
      dependencies: [
        .byName(name: "Tauri")
      ],
      path: "Sources")
  ]
)
