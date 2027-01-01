import XCTest

final class TripTests: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.paddletoday.mobile")
  var last = "start"
  func shot(_ name: String, _ wait: Double = 0.8) {
    Thread.sleep(forTimeInterval: wait)
    let item = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
    item.name = name
    item.lifetime = .keepAlways
    add(item)
    print("CAPTURE \(name)")
    if ["route-link","trips-link","recording","gallery","saved","resumed","journal","track","overview"].contains(name) {
      let visible = app.staticTexts.allElementsBoundByIndex.map { $0.label }.filter { !$0.isEmpty }
      print("VISIBLE \(name) \(visible.prefix(26))")
      print("PHOTOS \(name) \(app.images["Photo from your paddle"].exists)")
    }
    last = name
  }
  override func setUp() { super.setUp(); continueAfterFailure = false }
  override func tearDown() {
    if testRun?.failureCount ?? 0 > 0 {
      shot("failed-after-\(last)")
      print("TREE \(app.debugDescription.prefix(18000))")
    }
    super.tearDown()
  }
  func testProbe() {
    let host = XCUIApplication()
    host.launch()
    XCTAssertTrue(host.staticTexts["Simulator test host"].waitForExistence(timeout: 10))
    shot("host")
  }
  func button(_ label: String) -> XCUIElement {
    app.buttons.matching(NSPredicate(format:label == "Lake Harriet" ? "label CONTAINS[c] %@" : "label BEGINSWITH[c] %@",label)).firstMatch
  }
  func tap(_ label: String, timeout: Double = 7) {
    let b = button(label)
    XCTAssertTrue(b.waitForExistence(timeout: timeout),"Missing \(label)")
    if !b.isHittable { app.swipeUp() }
    XCTAssertTrue(b.isHittable, "Can't reach \(label)")
    b.tap()
    Thread.sleep(forTimeInterval:0.5)
  }
  func trips() {
    if name.contains("testGuest") {
      if app.state != .runningForeground { app.activate() }
    } else { app.launch() }
    XCTAssertTrue(app.wait(for:.runningForeground,timeout:20))
    if button("Browse all routes").waitForExistence(timeout:18) {
      shot("welcome")
      tap("Browse all routes")
    }
    shot("launch", 9)
    let tab = app.descendants(matching:.any).matching(NSPredicate(format:"label BEGINSWITH[c] 'Trips' OR label BEGINSWITH[c] 'My trips'"))
      .allElementsBoundByIndex.first { $0.isHittable && $0.frame.midY > self.app.frame.maxY - 105 }
    if let tab = tab { tab.tap() }
    else { app.coordinate(withNormalizedOffset: CGVector(dx:0.75,dy:0.925)).tap() }
    shot("trips", 3)
  }
  func testGuest() {
    trips()
    tap("Choose a route")
    shot("route-search")
  }
  func testLinks() {
    let spring = XCUIApplication(bundleIdentifier:"com.apple.springboard")
    let accept = spring.buttons["Open"]
    if accept.waitForExistence(timeout: 4) { accept.tap() }
    XCTAssertTrue(app.wait(for:.runningForeground,timeout:20))
    shot("route-link",18)
    print("READY_FOR_WARM")
    for _ in 0..<28 {
      if accept.exists { accept.tap() }
      if button("Choose a route").exists { break }
      Thread.sleep(forTimeInterval:1)
    }
    shot("trips-link",6)
    XCTAssertTrue(button("Choose a route").exists)
  }
  func testOverview() {
    trips()
    tap("Open trip")
    shot("overview", 8)
    XCTAssertTrue(button("Record paddle").exists)
    app.swipeUp()
    shot("overview-detail",2)
    tap("More trip options")
    shot("trip-options")
    tap("Recent changes")
    shot("changes")
    tap("Trip overview")
    tap("All trips")
    tap("History")
    shot("history")
  }
  func testRecap() {
    trips()
    tap("History")
    tap("View recap, Lake Harriet")
    shot("track-initial", 4)
    shot("track", 16)
    XCTAssertEqual(app.buttons.matching(NSPredicate(format:"label == 'Add photos'")).count,1)
    tap("All trips")
    tap("View recap, Rice Creek")
    shot("journal", 6)
    tap("Next photo")
    shot("gallery", 5)
    XCTAssertTrue(app.staticTexts["Lower bend"].exists)
    tap("More recap options")
    shot("recap-options")
    tap("Open trip plan")
    shot("past", 3)
    XCTAssertTrue(button("View recap").exists)
    tap("View recap")
    XCTAssertTrue(button("Add photos").exists)
  }
  func testRecording() {
    trips()
    tap("Record paddle")
    shot("prepare")
    tap("Change route")
    shot("choose")
    tap("Lake Harriet")
    shot("ready")
    tap("Start GPS recording")
    let spring = XCUIApplication(bundleIdentifier:"com.apple.springboard")
    for _ in 0..<10 {
      if button("Pause").exists { break }
      for label in ["Allow While Using App","Change to Always Allow","Always Allow"] {
        if spring.buttons[label].exists { spring.buttons[label].tap() }
      }
      Thread.sleep(forTimeInterval:1)
    }
    shot("starting",3)
    XCTAssertTrue(button("Pause").waitForExistence(timeout:25))
    shot("recording",10)
    tap("Pause")
    shot("paused")
    tap("Close recording")
    shot("mini")
    tap("Open recording")
    tap("Resume")
    XCTAssertTrue(button("Pause").waitForExistence(timeout:20))
    XCUIDevice.shared.press(.home)
    Thread.sleep(forTimeInterval:5)
    app.activate()
    shot("resumed",4)
    tap("Finish paddle")
    shot("confirm")
    if button("Finish & save").exists { tap("Finish & save") }
    else { spring.buttons["Finish & save"].tap() }
    XCTAssertTrue(button("Add photos").waitForExistence(timeout:12))
    shot("saved", 10)
  }
}
