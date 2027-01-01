import XCTest

final class TripTests: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.paddletoday.mobile")
  func shot(_ name: String) {
    let item = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
    item.name = name
    item.lifetime = .keepAlways
    add(item)
    print("CAPTURE \(name)")
  }
  func testProbe() {
    let host = XCUIApplication()
    host.launch()
    XCTAssertTrue(host.staticTexts["Simulator test host"].waitForExistence(timeout: 10))
    shot("host")
  }
}
