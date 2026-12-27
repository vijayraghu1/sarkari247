# PDF Studio browser audit

PDF Studio, Sarkari247 engine s4. Six upstream promotion, about and update commands were removed from the initial inventory. The inventory was recorded on the six-page test document before the browser download fixes. Enabled means available in that initial state. Selection, form fields, document protection and edit history can change availability.

Brave was used for command and output checks. Firefox also passed the common Studio browser test covering quick view, text search, highlight export, editing, PDF save, HTML report handoff and OCR model loading. The command bridge is enabled only in intercepted test responses.

The table records the strongest observation for each entry. Activated means the tool mode changed. A panel check covers opening the panel only. Pending includes actions without verified results. The checks do not certify document fidelity, redaction, signatures, encryption strength, native printing or compatibility with every file.

The browser suite in tests/pdf-studio.mjs includes regression cases for exports, page edits, text editing, highlights and reading. Supplemental checks used disposable generated fixtures.

| Command                        | Label                               | Initially enabled | Evidence                                                                         |
| ------------------------------ | ----------------------------------- | ----------------- | -------------------------------------------------------------------------------- |
| view.select_tool               | Select                              | Yes               | Activated select                                                                 |
| view.hand_tool                 | Hand                                | Yes               | Activated hand                                                                   |
| file.open                      | Open…                               | Yes               | Picked generated PDF in new tab                                                  |
| file.open_recent               | Open Recent                         | Yes               | Pending                                                                          |
| file.clear_recent              | Clear Recent Files                  | Yes               | Pending                                                                          |
| file.pin_folder                | Pin folder to Home…                 | Yes               | Pending                                                                          |
| create.blank                   | New blank PDF                       | Yes               | New one-page tab opened                                                          |
| measure.distance               | Measure distance                    | Yes               | Activated measure-distance                                                       |
| measure.perimeter              | Measure perimeter                   | Yes               | Activated measure-perimeter                                                      |
| measure.area                   | Measure area                        | Yes               | Activated measure-area                                                           |
| measure.scale                  | Set measurement scale               | Yes               | Pending                                                                          |
| measure.info                   | Measurement information             | Yes               | Pending                                                                          |
| measure.snap                   | Measurement snapping                | Yes               | Pending                                                                          |
| measure.export                 | Export measurements as CSV          | Yes               | Pending                                                                          |
| page.copy                      | Copy pages                          | Yes               | Page counts or angles verified on saved copies                                   |
| page.cut                       | Cut pages                           | Yes               | Page counts or angles verified on saved copies                                   |
| page.paste                     | Paste pages                         | Yes               | Page counts or angles verified on saved copies                                   |
| create.file                    | Create PDF from file…               | Yes               | Picked generated PDF in new tab                                                  |
| create.multiple                | Create PDF from multiple files…     | Yes               | Pending                                                                          |
| create.multiple_separate       | Create separate PDFs…               | Yes               | Pending                                                                          |
| create.images                  | Create PDF from images…             | Yes               | Dialog opened                                                                    |
| create.clipboard               | Create PDF from clipboard           | Yes               | Pending                                                                          |
| page.combine                   | Combine files…                      | Yes               | Entered combine workspace                                                        |
| file.save                      | Save                                | Yes               | Reopened edited PDFs                                                             |
| file.save_as                   | Save as…                            | Yes               | Page counts or angles verified on saved copies                                   |
| file.close                     | Close file                          | Yes               | Pending                                                                          |
| file.close_all                 | Close all                           | Yes               | Pending                                                                          |
| file.revert                    | Revert                              | No                | Pending                                                                          |
| print.dialog                   | Print…                              | Yes               | Pages 2–3 handed off as two images. System printing untested                     |
| file.properties                | Document properties…                | Yes               | Panel or dialog opened                                                           |
| file.word_count                | Word count…                         | Yes               | Pending                                                                          |
| edit.undo                      | Undo                                | No                | Combined sequence checked via page count and rotation after save                 |
| edit.redo                      | Redo                                | No                | Combined sequence checked via page count and rotation after save                 |
| edit.find                      | Find…                               | Yes               | Checked view state                                                               |
| edit.replace                   | Replace…                            | Yes               | Pending                                                                          |
| edit.advanced_search           | Advanced search…                    | Yes               | Panel or dialog opened                                                           |
| view.palette                   | Find tools and commands…            | Yes               | Checked view state                                                               |
| view.layout.single             | Single page                         | Yes               | Checked view state                                                               |
| view.layout.two_up             | Two-page view                       | Yes               | Checked view state                                                               |
| view.continuous                | Continuous scrolling                | Yes               | Checked view state                                                               |
| view.page_gaps                 | Show gaps between pages             | Yes               | Checked view state                                                               |
| view.layout.cover              | Show cover page in two-page view    | No                | Checked view state                                                               |
| view.fit_width_scrolling       | Fit to width scrolling              | Yes               | Width fit and continuous state observed                                          |
| view.fit_one_page              | Fit one full page                   | Yes               | Checked view state                                                               |
| view.fit_visible               | Fit visible                         | Yes               | Checked view state                                                               |
| view.marquee_zoom              | Marquee zoom                        | Yes               | Activated marquee-zoom                                                           |
| view.zoom.in                   | Zoom in                             | Yes               | Checked view state                                                               |
| view.zoom.out                  | Zoom out                            | Yes               | Checked view state                                                               |
| view.zoom.page_level           | Zoom to page level                  | Yes               | Checked view state                                                               |
| view.zoom.actual_size          | Actual size                         | Yes               | Checked view state                                                               |
| view.zoom.fit_width            | Fit to width                        | Yes               | Checked view state                                                               |
| view.rotate.cw                 | Rotate view clockwise               | Yes               | Checked view state                                                               |
| view.rotate.ccw                | Rotate view counterclockwise        | Yes               | Checked view state                                                               |
| view.first_page                | First page                          | Yes               | Checked view state                                                               |
| view.last_page                 | Last page                           | Yes               | Checked view state                                                               |
| view.next_page                 | Next page                           | Yes               | Checked view state                                                               |
| view.previous_page             | Previous page                       | Yes               | Checked view state                                                               |
| edit.copy                      | Copy                                | No                | Pending                                                                          |
| comment.copy                   | Copy comments                       | No                | Pending                                                                          |
| comment.paste                  | Paste comments                      | No                | Pending                                                                          |
| edit.column_select             | Column select                       | Yes               | Activated column-select                                                          |
| edit.snapshot                  | Take a snapshot                     | Yes               | Activated snapshot                                                               |
| view.full_screen               | Full screen mode                    | Yes               | Pending                                                                          |
| view.full_screen_with_menu_bar | Full screen mode with menu bar      | Yes               | Pending                                                                          |
| view.read_mode                 | Read mode                           | Yes               | Checked view state                                                               |
| view.split                     | Split                               | Yes               | Checked view state                                                               |
| view.toggle_interface          | Show or hide toolbars and panels    | Yes               | Checked view state                                                               |
| view.next_tab                  | Next tab                            | Yes               | Checked view state                                                               |
| view.previous_tab              | Previous tab                        | Yes               | Checked view state                                                               |
| view.previous_view             | Previous view                       | No                | Checked view state                                                               |
| view.next_view                 | Next view                           | No                | Checked view state                                                               |
| view.focus_page_input          | Go to page…                         | Yes               | Pending                                                                          |
| view.side_panel                | Show or hide the side panel         | Yes               | Checked view state                                                               |
| view.tools_pane                | Show or hide the Tools panel        | Yes               | Checked view state                                                               |
| view.rulers                    | Rulers                              | Yes               | Checked view state                                                               |
| ui.dock.reset                  | Reset side panels                   | Yes               | Checked view state                                                               |
| view.theme                     | Switch light / dark theme           | Yes               | Checked view state                                                               |
| view.theme.system              | Use system setting                  | Yes               | Pending                                                                          |
| view.theme.light               | Light gray                          | Yes               | Checked view state                                                               |
| view.theme.dark                | Dark gray                           | Yes               | Checked view state                                                               |
| comment.list                   | Comments panel                      | Yes               | Panel or dialog opened                                                           |
| comment.note                   | Add a sticky note                   | Yes               | Activated note                                                                   |
| comment.freetext               | Add a text box                      | Yes               | Activated freetext                                                               |
| comment.highlight              | Highlight text                      | Yes               | Annotation subtype checked in saved PDF                                          |
| comment.underline              | Underline text                      | Yes               | Activated underline                                                              |
| comment.strikeout              | Strikethrough text                  | Yes               | Activated strikeout                                                              |
| comment.squiggly               | Squiggly underline text             | Yes               | Activated squiggly                                                               |
| comment.freehand_highlight     | Freehand-Highlight                  | Yes               | Annotation subtype checked in saved PDF                                          |
| comment.ink                    | Draw freehand                       | Yes               | Annotation subtype checked in saved PDF                                          |
| comment.line                   | Draw a line                         | Yes               | Annotation subtype checked in saved PDF                                          |
| comment.arrow                  | Draw an arrow                       | Yes               | Annotation subtype checked in saved PDF                                          |
| comment.square                 | Draw a rectangle                    | Yes               | Annotation subtype checked in saved PDF                                          |
| comment.circle                 | Draw an oval                        | Yes               | Annotation subtype checked in saved PDF                                          |
| comment.polygon                | Draw a polygon                      | Yes               | Activated polygon                                                                |
| comment.polyline               | Draw connected lines                | Yes               | Activated polyline                                                               |
| comment.cloud                  | Draw a cloud                        | Yes               | Activated cloud                                                                  |
| comment.callout                | Add a callout                       | Yes               | Activated callout                                                                |
| comment.caret                  | Insert text                         | Yes               | Activated caret                                                                  |
| comment.replace                | Replace text                        | Yes               | Activated replace                                                                |
| comment.attach                 | Attach a file                       | Yes               | Pending                                                                          |
| comment.eraser                 | Erase drawings                      | Yes               | Activated eraser                                                                 |
| form.fields                    | Form fields panel                   | Yes               | Panel or dialog opened                                                           |
| form.clear                     | Clear form                          | No                | Pending                                                                          |
| comment.flatten                | Flatten comments                    | No                | Saved annotation count dropped from one to zero                                  |
| comment.import                 | Import comments…                    | Yes               | Pending                                                                          |
| comment.stamp                  | Add a stamp                         | Yes               | Pending                                                                          |
| comment.export                 | Export all comments to data file…   | No                | XFDF downloaded                                                                  |
| comment.hide_all               | Hide all comments                   | Yes               | Pending                                                                          |
| comment.summarize              | Summarize comments                  | No                | Pending                                                                          |
| form.import_data               | Import form data…                   | No                | Pending                                                                          |
| form.export_data               | Export form data…                   | No                | XFDF downloaded                                                                  |
| standards.pdfa                 | PDF/A…                              | Yes               | Pending                                                                          |
| actions.wizard                 | Action Wizard…                      | Yes               | Pending                                                                          |
| actions.distribution           | Prepare for distribution…           | Yes               | Pending                                                                          |
| actions.optimize_scans         | Optimize scanned documents…         | Yes               | Pending                                                                          |
| doc.compare                    | Compare files…                      | Yes               | Dialog opened                                                                    |
| form.detect                    | Detect form fields                  | Yes               | Pending                                                                          |
| form.merge_data                | Merge data files into spreadsheet…  | Yes               | Pending                                                                          |
| form.flatten                   | Flatten form fields                 | No                | Generated field no longer present after flattening                               |
| form.prepare                   | Prepare a form                      | Yes               | Panel or dialog opened                                                           |
| form.tab_order.row             | Tab order: by rows                  | No                | Pending                                                                          |
| form.tab_order.column          | Tab order: by columns               | No                | Pending                                                                          |
| form.tab_order.structure       | Tab order: by document structure    | No                | Pending                                                                          |
| form.calculation_order         | Calculation order                   | Yes               | Panel or dialog opened                                                           |
| edit.text                      | Add text                            | Yes               | Activated add-text                                                               |
| edit.edit_text                 | Edit text & images                  | Yes               | Saved and found Hindi character                                                  |
| edit.link                      | Add or edit links                   | Yes               | Activated link                                                                   |
| edit.attach                    | Attach a file…                      | Yes               | Added notes.txt through the file picker and checked its entry in the saved PDF   |
| edit.links_from_urls           | Create links from URLs              | Yes               | Two links added then removed, checked saved annotations                          |
| edit.remove_links              | Remove all links                    | Yes               | Two links added then removed, checked saved annotations                          |
| edit.bates                     | Add Bates numbering…                | Yes               | Panel or dialog opened                                                           |
| edit.image                     | Add image…                          | Yes               | Inserted PNG and checked for an XObject in the saved PDF                         |
| redact.mark                    | Redact text and images              | Yes               | Redact annotation saved. Removal of underlying content untested                  |
| redact.pages                   | Redact pages…                       | Yes               | Panel or dialog opened                                                           |
| redact.search                  | Find text and redact…               | Yes               | Pending                                                                          |
| redact.properties              | Redaction properties…               | Yes               | Pending                                                                          |
| redact.apply                   | Apply redactions…                   | No                | Pending                                                                          |
| redact.clear                   | Clear redaction marks               | No                | Saved annotation count dropped from one to zero                                  |
| protect.remove_hidden          | Remove hidden information…          | Yes               | Pending                                                                          |
| redact.sanitize                | Sanitize document…                  | Yes               | Pending                                                                          |
| form.field.properties          | Field properties…                   | No                | Pending                                                                          |
| form.add.text                  | Add a text field                    | Yes               | Reopened saved Text1 field                                                       |
| form.add.text_table            | Add text field table                | Yes               | Activated field-text_table                                                       |
| form.add.checkbox              | Add a checkbox                      | Yes               | Activated field-checkbox                                                         |
| form.add.radio                 | Add a radio button                  | Yes               | Activated field-radio                                                            |
| form.add.combo                 | Add a drop-down list                | Yes               | Activated field-combo                                                            |
| form.add.list                  | Add a list box                      | Yes               | Activated field-list                                                             |
| form.add.button                | Add a button                        | Yes               | Activated field-button                                                           |
| form.add.image                 | Add an image field                  | Yes               | Activated field-image                                                            |
| form.add.date                  | Add a date field                    | Yes               | Activated field-date                                                             |
| form.add.signature             | Add a digital signature field       | Yes               | Activated field-signature                                                        |
| sign.digital                   | Digitally sign                      | Yes               | Entered signature placement mode only                                            |
| sign.certify                   | Certify (visible signature)         | Yes               | Entered signature placement mode only                                            |
| sign.certify_invisible         | Certify (invisible signature)       | Yes               | Pending                                                                          |
| sign.validate                  | Validate all signatures             | Yes               | Pending                                                                          |
| sign.panel                     | Signatures panel                    | Yes               | Panel or dialog opened                                                           |
| sign.fill.text                 | Fill & Sign: add text               | Yes               | Activated fill-text                                                              |
| sign.fill.check                | Fill & Sign: checkmark              | Yes               | Activated fill-check                                                             |
| sign.fill.cross                | Fill & Sign: cross                  | Yes               | Activated fill-cross                                                             |
| sign.fill.dot                  | Fill & Sign: dot                    | Yes               | Activated fill-dot                                                               |
| sign.fill.line                 | Fill & Sign: line                   | Yes               | Activated fill-line                                                              |
| sign.fill.date                 | Fill & Sign: date                   | Yes               | Activated fill-date                                                              |
| sign.fill.signature            | Fill & Sign: sign                   | Yes               | Pending                                                                          |
| sign.fill.initials             | Fill & Sign: initials               | Yes               | Pending                                                                          |
| sign.fill.signature.change     | Fill & Sign: change signature       | Yes               | Pending                                                                          |
| sign.fill.signature.remove     | Fill & Sign: remove saved signature | Yes               | Pending                                                                          |
| sign.fill.initials.remove      | Fill & Sign: remove saved initials  | Yes               | Pending                                                                          |
| sign.fill.initials.change      | Fill & Sign: change initials        | Yes               | Pending                                                                          |
| export.image                   | Export to image…                    | Yes               | Six PNG downloads with valid signatures                                          |
| optimize.reduce                | Reduce file size…                   | Yes               | Pending                                                                          |
| optimize.advanced              | Optimize PDF…                       | Yes               | Panel or dialog opened                                                           |
| optimize.audit                 | Audit space usage…                  | Yes               | Panel or dialog opened                                                           |
| export.text                    | Export to text…                     | Yes               | Text checked in downloaded file                                                  |
| export.docx                    | Export to Word…                     | Yes               | Opened ZIP and verified main Office XML entry                                    |
| export.pptx                    | Export to PowerPoint…               | Yes               | Opened ZIP and verified main Office XML entry                                    |
| export.html                    | Export to HTML…                     | Yes               | Text checked in downloaded file                                                  |
| export.rtf                     | Export to RTF…                      | Yes               | RTF signature checked                                                            |
| app.preferences                | Preferences…                        | Yes               | Panel or dialog opened                                                           |
| tools.js_console               | JavaScript console…                 | Yes               | Pending                                                                          |
| tools.document_js              | Document JavaScripts…               | Yes               | Pending                                                                          |
| ocr.recognize                  | Recognize text…                     | Yes               | Scanned English image saved and both text lines extracted                        |
| ocr.enhance_camera             | Enhance camera image                | Yes               | Activated tool mode                                                              |
| ocr.enhance                    | Enhance scanned file…               | Yes               | Panel or dialog opened                                                           |
| ocr.recognize_batch            | Recognize text in multiple files…   | Yes               | Pending                                                                          |
| ocr.correct                    | Correct recognized text…            | Yes               | Pending                                                                          |
| a11y.check                     | Check for accessibility…            | Yes               | Panel or dialog opened                                                           |
| a11y.find_untagged             | Find untagged content               | Yes               | Detected untagged content and rechecked after tagging. No conformance assessment |
| a11y.autotag                   | Automatically tag PDF               | Yes               | Detected untagged content and rechecked after tagging. No conformance assessment |
| a11y.report                    | Open accessibility report           | Yes               | Pending                                                                          |
| a11y.reading_options           | Change reading options…             | Yes               | Panel or dialog opened                                                           |
| a11y.alt_text                  | Add alternate text…                 | Yes               | Pending                                                                          |
| a11y.autotag_fields            | Tag form fields                     | Yes               | Pending                                                                          |
| a11y.tags                      | Tags panel                          | Yes               | Panel or dialog opened                                                           |
| export.all_images              | Export all images…                  | Yes               | Pending                                                                          |
| edit.header_footer             | Add header & footer…                | Yes               | Panel or dialog opened                                                           |
| edit.header_footer.update      | Update header & footer…             | No                | Pending                                                                          |
| edit.header_footer.remove      | Remove header & footer              | No                | Pending                                                                          |
| edit.watermark                 | Add watermark…                      | Yes               | Read watermark after password-protected save with the test password              |
| edit.watermark.update          | Update watermark…                   | No                | Pending                                                                          |
| edit.watermark.remove          | Remove watermark                    | No                | Pending                                                                          |
| edit.background                | Add background…                     | Yes               | Panel or dialog opened                                                           |
| edit.background.update         | Update background…                  | No                | Pending                                                                          |
| edit.background.remove         | Remove background                   | No                | Pending                                                                          |
| protect.password               | Protect using password…             | Yes               | Read watermark after password-protected save with the test password              |
| protect.remove                 | Remove security                     | No                | Pending                                                                          |
| protect.unlock                 | Enter permissions password…         | No                | Pending                                                                          |
| protect.properties             | Security properties…                | Yes               | Panel or dialog opened                                                           |
| page.organize                  | Organize pages                      | Yes               | Panel or dialog opened                                                           |
| bookmark.add                   | New bookmark                        | Yes               | Pending                                                                          |
| bookmark.from_structure        | New bookmarks from structure        | Yes               | Missing tagged headings handled. Success case pending                            |
| bookmark.from_text_styles      | New bookmarks from text styles…     | Yes               | Panel or dialog opened                                                           |
| page.rotate                    | Rotate pages clockwise              | Yes               | Combined sequence checked via page count and rotation after save                 |
| page.rotate_ccw                | Rotate pages counterclockwise       | Yes               | Page counts or angles verified on saved copies                                   |
| page.delete                    | Delete pages                        | Yes               | Page counts or angles verified on saved copies                                   |
| page.insert_blank              | Insert blank page                   | Yes               | Page counts or angles verified on saved copies                                   |
| page.rotate_dialog             | Rotate pages…                       | Yes               | Panel or dialog opened                                                           |
| page.duplicate                 | Duplicate pages                     | Yes               | Combined sequence checked via page count and rotation after save                 |
| page.reverse                   | Reverse pages                       | Yes               | Page counts or angles verified on saved copies                                   |
| page.crop                      | Crop pages                          | Yes               | Activated tool mode                                                              |
| page.boxes                     | Set page boxes…                     | Yes               | Panel or dialog opened                                                           |
| page.insert                    | Insert pages from file…             | Yes               | Pending                                                                          |
| page.replace                   | Replace pages…                      | Yes               | Dialog opened                                                                    |
| page.extract                   | Extract pages…                      | Yes               | Two pages extracted into a new tab and saved                                     |
| page.split                     | Split document…                     | Yes               | Reopened three two-page PDFs                                                     |
| page.number                    | Number pages…                       | Yes               | Panel or dialog opened                                                           |
| prepress.marks                 | Add printer marks…                  | Yes               | Panel or dialog opened                                                           |
| prepress.marks.remove          | Remove printer marks                | No                | Pending                                                                          |
| prepress.convert_colors        | Convert colours…                    | Yes               | Panel or dialog opened                                                           |
| prepress.hairlines             | Fix hairlines…                      | Yes               | Panel or dialog opened                                                           |
| page.properties                | Page properties…                    | Yes               | Panel or dialog opened                                                           |
| help.shortcuts                 | Keyboard shortcuts                  | Yes               | Panel or dialog opened                                                           |
| ui.panel                       | Side panel                          | Yes               | Pending                                                                          |
