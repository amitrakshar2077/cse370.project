---
title: The first idea
part: Background
---
The outline we started from, before the diagram: **a website that sells circuit components, plus a list of projects.** Some of it has changed since, as the next section shows.

1. **Component catalogue**
   - **Components**
     - Specs, package (DIP / SMD), pinout, datasheet
     - Resistors, capacitors, ICs, microcontrollers, sensors, modules
   - **Manufacturers** and **categories**
   - **Substitutes:** parts that can replace each other (e.g. LM7805 ↔ L7805)
   - **Search and filter** by name, category, spec (resistance, voltage, pin count), package, in stock
   - **Sort by** price, popularity (used in most guides)
2. **Shop list and prices**
   - **Shops** (local + online)
   - Price history
   - Cheapest shop per component, lowest price ever
   - Out of stock / back in stock tracking
   - Dead links / new links posting system by users
3. **Circuit guides**
   - **Guides**
     - Difficulty, description, circuit diagram, tools needed
     - Step-by-step build instructions
   - **Bill of materials (BOM):** components + quantity per guide
   - **Variants / side tasks:** guides built on top of another guide
   - **Derived tables**
     - Cheapest shop to buy a whole BOM from
     - Guides you can build with parts in stock

### Entities, first list

1. Component (superclass)
   - Resistor, Capacitor, IC, Microcontroller, Sensor, Module (disjoint)
2. Manufacturer, Category, Shop, Tool
3. Weak entity Pin (owner: Component), Datasheet
4. Weak entity Listing (owners: Component, Shop), PriceStockChange (owner: Listing)
5. Guide, weak entity Step (owner: Guide)
6. BOM (Guide–Component, with quantity)
7. SubstituteFor (Component–Component), BasedOn (Guide–Guide)

### Entities, second list

1. Parts / components
   - Schematics
2. Projects related to components
   - Beginner / advanced
3. Stores / vendors
4. Learning materials
