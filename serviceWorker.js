console.log("Duplicate warden running");

let duplicateFilePath = null;

chrome.downloads.onCreated.addListener((download)=>{

    let filename = download.filename.split('\\').pop();
    let fileSize = download.fileSize || 0;

    console.log("Download started:", filename);

    checkDuplicate(filename, fileSize, download.id);

});


function normalizeName(name){

    return name
        .toLowerCase()
        .replace(/\(\d+\)/g,"")
        .replace(".pdf","");

}


function checkDuplicate(filename, fileSize, downloadId){

    chrome.storage.local.get(["files"], (data)=>{

        let files = data.files || [];

        let newName = normalizeName(filename);

        let duplicate = files.find(file=>{

            let storedName = normalizeName(file.name);

            return storedName.includes(newName) &&
                   file.size == fileSize;

        });

        if(duplicate){

            console.log("Duplicate detected — canceling download");

            duplicateFilePath = duplicate.path;

            chrome.downloads.cancel(downloadId);

            chrome.notifications.create("duplicateAlert",{

                type: "basic",
                iconUrl: "icon.png",
                title: "Duplicate Warden",
                message: "Duplicate file detected. Download canceled.",

                buttons:[
                    {title: "Open existing file"},
                    {title: "Download anyway"}
                ]

            });

        }
        else{

            chrome.downloads.onChanged.addListener((delta)=>{

                if(delta.id === downloadId && delta.state?.current === "complete"){

                    chrome.downloads.search({id: downloadId}, (res)=>{

                        let file = res[0];

                        files.push({
                            name: filename,
                            size: file.fileSize,
                            path: file.filename
                        });

                        chrome.storage.local.set({files: files});

                        console.log("File saved to history");

                    });

                }

            });

        }

    });

}


chrome.notifications.onButtonClicked.addListener((notifId, btnIndex)=>{

    if(notifId !== "duplicateAlert") return;

    if(btnIndex === 0){

        //chrome.downloads.showDefaultFolder();
        chrome.tabs.create({
    url: "file://" + duplicateFilePath
});

    }

    if(btnIndex === 1){

        console.log("User wants to download anyway");

    }

});